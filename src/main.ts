/**
 * 入口：游戏外壳路由。
 * 流程：标题 → 大厅 →（队伍编成/图鉴/英雄招募）→ 爬塔地图 → 战斗 → 奖励 → …… → 结算回大厅。
 * 战斗内操作：1/2/3 技能，A 普攻，S 切换；全局 Esc 返回上级。
 */
import type { BattleState } from './battle/types';
import {
  newRun, battleOf, settleBattle, currentRewards, advanceFloor, chooseNode, skipReward,
  buyItem, leaveShop,
  type RunState, type NodeKind,
} from './run/run';
import { ITEMS } from '../config/items';
import { TOWER_TOTAL } from '../config/tower';
import type { RelicDef } from '../config/relics';
import { stepBattle } from './battle/engine';
import { availableActions, doSwitch, playerAttack, useItem } from './battle/actions';
import { render, posOf, VIEW_W, VIEW_H, type Button, type RunHud } from './ui/render';
import { drawRewardOverlay, drawEndOverlay, type MenuHit } from './ui/menus';
import { loadAssets, type Assets } from './ui/sprites';
import { buildScene, type SceneLayers } from './ui/scene';
import { diffEvents } from './ui/events';
import { FxLayer } from './ui/fx';
import {
  defaultSave, loadSave, writeSave, partyFromOrder, starBonusMods, finishRun, defaultOrder,
  type MetaSave, type RunSummary,
} from './meta/save';
import { pullHeroes } from './meta/gacha';
import { addXp } from './meta/level';
import { doTransfer } from './meta/transfer';
import { drawShellBackdrop, drawToast, showToast, type Hit } from './ui/widgets';
import { sfx } from './ui/audio';
import { drawTitle } from './screens/title';
import { drawHub } from './screens/hub';
import { drawParty } from './screens/party';
import { drawCollection, type CollectionTab } from './screens/collection';
import { drawHeroDetail } from './screens/hero';
import { drawGacha, emptyGachaView, type GachaView } from './screens/gacha';
import { drawMap } from './screens/map';
import { drawShop } from './screens/shop';
import { PARTY } from '../config/battle';

const canvas = document.getElementById('game') as HTMLCanvasElement;
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d')!;

type Screen = 'title' | 'hub' | 'party' | 'collection' | 'hero' | 'gacha' | 'map' | 'shop' | 'battle' | 'reward' | 'end';

let save: MetaSave = defaultSave();
let screen: Screen = 'title';
let helpOpen = false;
let run: RunState | null = null;
let state: BattleState | null = null;
let rewards: RelicDef[] = [];
let rewardHits: MenuHit[] = [];
let endSummary: RunSummary | null = null;
let endedAt: number | null = null; // 战斗结束后的缓冲时间戳（留时间看斩杀特效）
let prev: BattleState | null = null;
let buttons: Button[] = [];
let shellHits: Hit[] = [];
let selectedHero: string | null = null;
let heroViewId: string | null = null;
let transferOpen = false;
let colTab: CollectionTab = 'heroes';
let gachaView: GachaView = emptyGachaView();

const fx = new FxLayer();
let assets: Assets | null = null;
let scene: SceneLayers | null = null;

const nowSec = () => performance.now() / 1000;
const persist = () => writeSave(save);
const hudOf = (): RunHud | undefined =>
  run ? { floor: run.floor, total: TOWER_TOTAL, relicCount: run.relics.length } : undefined;

function snapshot(s: BattleState): BattleState {
  return JSON.parse(JSON.stringify(s));
}

function emitFx(): void {
  if (!state) return;
  const events = diffEvents(prev, state);
  // 音效：每帧同类事件只响一次；休整回复的微量回血不发声
  let attacked = false, bossAtk = false, hitBoss = false, hurtP = false, healed = false;
  let combo: string | null = null, smashed = false, switched = false, died = false;
  for (const e of events) {
    if (e.kind === 'attack') attacked = true;
    else if (e.kind === 'bossAttack') bossAtk = true;
    else if (e.kind === 'damage') { if (e.targetId === 'boss') hitBoss = true; else hurtP = true; }
    else if (e.kind === 'heal') { if (e.amount >= 140) healed = true; }
    else if (e.kind === 'combo') combo = e.tag;
    else if (e.kind === 'smash') smashed = true;
    else if (e.kind === 'switch') switched = true;
    else if (e.kind === 'death') died = true;
  }
  if (attacked) sfx.attack();
  if (bossAtk) sfx.bossAttack();
  if (hitBoss) sfx.hitBoss();
  if (hurtP) sfx.hurt();
  if (healed) sfx.heal();
  if (combo) sfx.comboTag(combo);
  if (smashed) sfx.smash();
  if (switched) sfx.switchIn();
  if (died) sfx.death();
  fx.push(events, nowSec(), id => posOf(state!, id));
  prev = snapshot(state);
}

/** 开始一轮爬塔（携带编队与星级加成） */
function startRun(): void {
  save.runs += 1;
  persist();
  run = newRun({ party: partyFromOrder(save.partyOrder, save.levels, save.classes), extraMods: starBonusMods(save) });
  state = null;
  endSummary = null;
  fx.reset();
  screen = 'map';
}

function enterBattle(): void {
  if (!run) return;
  state = battleOf(run);
  const eid = state.boss.cfg.id;
  if (!save.enemiesSeen.includes(eid)) {
    save.enemiesSeen.push(eid);
    persist();
  }
  prev = null;
  endedAt = null;
  fx.reset();
  stepBattle(state);
  emitFx();
  screen = 'battle';
}

function abandonRun(msg?: string): void {
  run = null;
  state = null;
  endSummary = null;
  screen = 'hub';
  if (msg) showToast(msg, nowSec());
}

function goHub(): void {
  run = null;
  state = null;
  endSummary = null;
  rewards = [];
  screen = 'hub';
}

function act(fn: () => void): void {
  if (screen !== 'battle' || !state || state.result !== 'ongoing' || !state.activeUnitId) return;
  try {
    fn();
  } catch (e) {
    console.warn('指令被拒绝:', e);
    return;
  }
  emitFx();
  stepBattle(state);
  emitFx();
}

function useSkillByKey(idx: number): void {
  if (!state?.activeUnitId) return;
  const u = state.units.find(x => x.cfg.id === state!.activeUnitId)!;
  const skillId = u.cfg.skills[idx];
  const ok = availableActions(state, u.cfg.id).some(a => a.type === 'skill' && a.skillId === skillId);
  if (ok) act(() => playerAttack(state!, u.cfg.id, skillId));
}

/** 三选一/四选一确认：记录遗物并回到地图 */
function chooseReward(i: number): void {
  if (screen !== 'reward' || !run) return;
  const r = rewards[i];
  if (!r) return;
  if (!save.relicsSeen.includes(r.id)) save.relicsSeen.push(r.id);
  sfx.coin();
  advanceFloor(run, r.id);
  persist();
  rewards = [];
  rewardHits = [];
  screen = 'map';
}

/** 地图选路 */
function pickNode(kind: NodeKind): void {
  if (!run || screen !== 'map') return;
  const out = chooseNode(run, kind);
  if (!out) return;
  if (out.relicId) sfx.coin();
  if (out.relicId && !save.relicsSeen.includes(out.relicId)) save.relicsSeen.push(out.relicId);
  persist();
  if (out.battle) enterBattle();
  else if (out.shop) screen = 'shop';
  else if (out.message) showToast(out.message, nowSec());
}

function doPull(times: number): void {
  const results = pullHeroes(save, times);
  if (!results) {
    showToast('星尘不足，先去爬塔赚取星尘吧', nowSec());
    return;
  }
  persist();
  sfx.pull();
  gachaView = { results, start: nowSec(), skipped: false };
}

/** 每帧：战斗分出胜负→停留1.1秒→结算并切换界面 */
function updateScreens(now: number): void {
  if (screen !== 'battle' || !state || state.result === 'ongoing') return;
  if (endedAt === null) {
    endedAt = now + 1.1;
    if (state.result === 'win') sfx.victory();
    else sfx.defeat();
    return;
  }
  if (now < endedAt) return;
  endedAt = null;
  if (!run) return;
  settleBattle(run, state);
  if (run.phase === 'reward') {
    rewards = currentRewards(run);
    if (rewards.length === 0) {
      skipReward(run);
      showToast('遗物已集齐，全员回复 20% HP', nowSec());
      screen = 'map';
    } else {
      screen = 'reward';
    }
  } else {
    endSummary = finishRun(save, run);
    if (endSummary.levelsGained > 0) sfx.levelup();
    persist();
    screen = 'end';
  }
}

window.addEventListener('keydown', ev => {
  sfx.unlock();
  const k = ev.key.toLowerCase();
  if (k === 'm') {
    const muted = sfx.toggle();
    showToast(muted ? '音效已关闭' : '音效已开启', nowSec());
    return;
  }
  if (screen === 'title') {
    if (helpOpen) { helpOpen = false; return; }
    if (k === 'enter' || k === ' ') screen = 'hub';
    return;
  }
  if (k === 'escape') {
    if (screen === 'hub') screen = 'title';
    else if (screen === 'party' || screen === 'collection') screen = 'hub';
    else if (screen === 'hero') {
      if (transferOpen) transferOpen = false;
      else screen = 'collection';
    }
    else if (screen === 'gacha') {
      if (gachaView.results) gachaView = emptyGachaView();
      else screen = 'hub';
    } else if (screen === 'map') abandonRun('已放弃本轮挑战');
    else if (screen === 'battle') abandonRun('已放弃本轮挑战');
    return;
  }
  if (screen === 'gacha') {
    if (gachaView.results) {
      if (k === 'enter' || k === ' ') {
        if (gachaView.skipped) gachaView = emptyGachaView();
        else gachaView.skipped = true;
      }
      return;
    }
    if (k === '1') doPull(1);
    else if (k === '2') doPull(10);
    return;
  }
  if (screen === 'map' && run) {
    const idx = Number(k) - 1;
    if (idx >= 0 && idx < run.nodes.length) pickNode(run.nodes[idx]);
    return;
  }
  if (screen === 'reward') {
    const idx = Number(k) - 1;
    if (idx >= 0 && idx < rewards.length) chooseReward(idx);
    return;
  }
  if (screen === 'end') {
    if (k === 'enter' || k === ' ') goHub();
    return;
  }
  if (screen === 'hero') {
    if (!transferOpen) {
      if (k === 'arrowleft') cycleHero(-1);
      else if (k === 'arrowright') cycleHero(1);
    }
    return;
  }
  if (screen === 'party' && selectedHero) {
    // 数字键不好定位，交给鼠标；保留 Esc 返回
    return;
  }
  if (screen !== 'battle' || !state?.activeUnitId) return;
  const id = state.activeUnitId;
  if (k === '1' || k === '2' || k === '3') useSkillByKey(Number(k) - 1);
  else if (k === '4' || k === '5' || k === '6') {
    const owned = ITEMS.filter(it => (state!.items[it.id] ?? 0) > 0).map(it => it.id);
    const itemId = owned[Number(k) - 4];
    if (itemId) act(() => useItem(state!, id, itemId));
  }
  else if (k === 'a') act(() => playerAttack(state!, id, null));
  else if (k === 's') {
    const ok = availableActions(state, id).some(a => a.type === 'switch');
    if (ok) act(() => doSwitch(state!, id));
  }
});

canvas.addEventListener('pointerdown', () => sfx.unlock());
canvas.addEventListener('click', ev => {
  const rect = canvas.getBoundingClientRect();
  const mx = (ev.clientX - rect.left) * (canvas.width / rect.width);
  const my = (ev.clientY - rect.top) * (canvas.height / rect.height);
  const inHit = (h: Hit | MenuHit) => mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h;

  if (screen === 'end') { goHub(); return; }
  if (screen === 'reward') {
    for (let i = 0; i < rewardHits.length; i++) {
      if (inHit(rewardHits[i])) { chooseReward(i); return; }
    }
    return;
  }
  if (screen === 'battle') {
    for (const b of buttons) {
      if (inHit(b)) {
        sfx.ui();
        const id = state!.activeUnitId!;
        if (b.action === 'basic') act(() => playerAttack(state!, id, null));
        else if (b.action === 'skill') act(() => playerAttack(state!, id, b.skillId!));
        else if (b.action === 'item') act(() => useItem(state!, id, b.itemId!));
        else act(() => doSwitch(state!, id));
        return;
      }
    }
    return;
  }

  for (const h of shellHits) {
    if (!inHit(h)) continue;
    sfx.ui();
    handleShellHit(h.id);
    return;
  }
});

function cycleHero(dir: number): void {
  if (!heroViewId) return;
  const ids = Object.keys(PARTY);
  const i = ids.indexOf(heroViewId);
  heroViewId = ids[(i + dir + ids.length) % ids.length];
  transferOpen = false;
}

function handleShellHit(id: string): void {
  if (id === 'enter') { screen = 'hub'; return; }
  if (id === 'help') { helpOpen = true; return; }
  if (id === 'closeHelp') { helpOpen = false; return; }
  if (id === 'back') {
    if (screen === 'hub') screen = 'title';
    else if (screen === 'hero') {
      if (transferOpen) transferOpen = false;
      else screen = 'collection';
    }
    else if (screen === 'gacha' && gachaView.results) gachaView = emptyGachaView();
    else if (screen === 'shop') { if (run) { leaveShop(run); screen = 'map'; } }
    else if (screen !== 'map') screen = 'hub';
    return;
  }
  if (id === 'prev') { cycleHero(-1); return; }
  if (id === 'next') { cycleHero(1); return; }
  if (id === 'nav:tower') { startRun(); return; }
  if (id === 'nav:party') { selectedHero = null; screen = 'party'; return; }
  if (id === 'nav:collection') { screen = 'collection'; return; }
  if (id === 'nav:gacha') { gachaView = emptyGachaView(); screen = 'gacha'; return; }

  if (id.startsWith('heroinfo:')) { heroViewId = id.slice(9); transferOpen = false; screen = 'hero'; return; }
  if (id === 'transfer') { transferOpen = true; return; }
  if (id === 'tclose') { transferOpen = false; return; }
  if (id.startsWith('tclass:')) {
    if (!heroViewId) return;
    const tid = id.slice(7);
    if (doTransfer(save, heroViewId, tid)) {
      persist();
      sfx.transferSfx();
      transferOpen = false;
      showToast(`${PARTY[heroViewId].name} 转职为「${tid}」`, nowSec());
    }
    return;
  }

  if (id.startsWith('hero:')) {
    const hero = id.slice(5);
    if (selectedHero === null) selectedHero = hero;
    else if (selectedHero === hero) selectedHero = null;
    else {
      const order = save.partyOrder;
      const a = order.indexOf(selectedHero);
      const b = order.indexOf(hero);
      if (a >= 0 && b >= 0) {
        [order[a], order[b]] = [order[b], order[a]];
        persist();
      }
      selectedHero = null;
    }
    return;
  }
  if (id === 'party:reset') {
    save.partyOrder = defaultOrder();
    selectedHero = null;
    persist();
    return;
  }
  if (id.startsWith('tab:')) { colTab = id.slice(4) as CollectionTab; return; }

  if (id === 'pull:1') { doPull(1); return; }
  if (id === 'pull:10') { doPull(10); return; }
  if (id === 'skip') { gachaView.skipped = true; return; }
  if (id === 'close') { gachaView = emptyGachaView(); return; }

  if (id === 'abandon') { abandonRun('已放弃本轮挑战'); return; }
  if (id.startsWith('node:')) { pickNode(id.slice(5) as NodeKind); return; }

  if (id === 'leave') {
    if (run && screen === 'shop') { leaveShop(run); screen = 'map'; }
    return;
  }
  if (id.startsWith('buy:')) {
    if (!run) return;
    const itemId = id.slice(4);
    if (buyItem(run, itemId)) {
      sfx.coin();
      showToast('已购买，战斗中可直接使用', nowSec());
    } else {
      sfx.deny();
      showToast(run.shopBought.includes(itemId) ? '本店已售罄' : '金币不足', nowSec());
    }
    return;
  }
}

function loop(): void {
  const now = nowSec();
  updateScreens(now);
  if (!assets || !scene) {
    requestAnimationFrame(loop);
    return;
  }
  switch (screen) {
    case 'battle':
      buttons = render(ctx, state!, assets, scene, fx, now, hudOf());
      shellHits = [];
      break;
    case 'reward':
      buttons = [];
      if (state) render(ctx, state, assets, scene, fx, now, hudOf());
      if (run) rewardHits = drawRewardOverlay(ctx, run, rewards, now);
      break;
    case 'end':
      buttons = [];
      if (state) render(ctx, state, assets, scene, fx, now, hudOf());
      if (run && endSummary) drawEndOverlay(ctx, run, endSummary, now);
      break;
    default: {
      drawShellBackdrop(ctx, scene, now);
      if (screen === 'title') shellHits = drawTitle(ctx, save, now, helpOpen);
      else if (screen === 'hub') shellHits = drawHub(ctx, save, now);
      else if (screen === 'party') shellHits = drawParty(ctx, save, assets, now, selectedHero);
      else if (screen === 'collection') shellHits = drawCollection(ctx, save, colTab, now, assets);
      else if (screen === 'hero' && heroViewId) shellHits = drawHeroDetail(ctx, save, heroViewId, now, assets, transferOpen);
      else if (screen === 'gacha') shellHits = drawGacha(ctx, save, gachaView, now, assets);
      else if (screen === 'map' && run) shellHits = drawMap(ctx, run, save, now);
      else if (screen === 'shop' && run) shellHits = drawShop(ctx, run, save, now);
    }
  }
  drawToast(ctx, now);
  requestAnimationFrame(loop);
}

async function boot(): Promise<void> {
  save = loadSave();
  try {
    assets = await loadAssets();
    scene = buildScene(assets.dungeon);
  } catch (e) {
    ctx.fillStyle = '#ff6b5e';
    ctx.font = '16px sans-serif';
    ctx.fillText(String(e), 40, 60);
    return;
  }
  loop();
}

// 仅开发态暴露，供Playwright验收脚本读取界面状态（生产构建不包含）
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__dbg = {
    get screen() { return screen; },
    get floor() { return run?.floor ?? 0; },
    get phase() { return run?.phase ?? '-'; },
    get dust() { return save.dust; },
    get bestFloor() { return save.bestFloor; },
    get order() { return save.partyOrder.join(','); },
    get gacha() { return gachaView.results ? gachaView.results.length : 0; },
    get hero() { return heroViewId; },
    get hits() { return shellHits.length; },
    get levels() { return Object.fromEntries(Object.entries(save.levels).map(([k, v]) => [k, v.lv])); },
    get classes() { return { ...save.classes }; },
    get xp() { return run?.xp ?? 0; },
    get gold() { return run?.gold ?? 0; },
    get nodes() { return run ? [...run.nodes] : []; },
    giveGold(n: number) { if (run) run.gold += n; },
    get items() { return run ? { ...run.items } : {}; },
    get muted() { return sfx.muted; },
    grantXp(n: number) {
      for (const id of save.partyOrder) addXp(save.levels, id, n, Math.random, save.classes[id]);
      persist();
    },
    forceLose() { if (state && screen === 'battle') state.result = 'lose'; },
  };
}

boot();
