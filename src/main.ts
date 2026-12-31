/**
 * 入口：游戏外壳路由 + 3D 舞台驱动 + HTML/CSS/SVG 古典曜石覆盖层 UI。
 * 流程：标题 → 大厅 →（队伍编成/图鉴/英雄档案/英雄招募）→ 爬塔地图 → 战斗 → 奖励 → …… → 结算回大厅。
 * 战斗内操作：1/2/3 技能，A 普攻，S 切换，Q 星辉连携，4/5/6 道具，F 自动，X 倍速，M 音效，Esc 暂停菜单。
 */
import './ui/hud.css';
import type { BattleState } from './battle/types';
import {
  newRun, battleOf, settleBattle, currentRewards, advanceFloor, chooseNode, skipReward,
  buyItem, buyShopRelic, buyShopHeal, rerollShopRelic, resolveEventChoice, leaveShop, swapRunParty,
  type RunState, type NodeKind,
} from './run/run';
import { ITEMS } from '../config/items';
import { TOWER_TOTAL } from '../config/tower';
import { RELICS, type RelicDef } from '../config/relics';
import { autoPlayerAction, stepOnce } from './battle/engine';
import { BOSS_PHASE2 } from './battle/state';
import { availableActions, doSwitch, playerAttack, useComboBurst, useItem } from './battle/actions';
import {
  renderBattleStage, initStage, renderShellBackdrop, setStagePointer, setStageBiome,
  triggerStageVfx, clearStageVfx, posOf, VIEW_W, VIEW_H, type RunHud,
} from './ui/render';
import { loadAssets, type Assets } from './ui/sprites';
import { buildPortraitCache, type PortraitCache } from './ui/portraits';
import { diffEvents } from './ui/events';
import { FxLayer } from './ui/fx';
import {
  defaultSave, loadSave, writeSave, partyFromOrder, starBonusMods, finishRun, defaultOrder,
  claimMilestone, saveActiveRun, loadActiveRun, clearActiveRun,
  type MetaSave, type RunSummary,
} from './meta/save';
import { pullHeroes } from './meta/gacha';
import { addXp } from './meta/level';
import { doTransfer } from './meta/transfer';
import { sfx } from './ui/audio';
import type { CollectionTab } from './screens/collection';
import { emptyGachaView, type GachaView } from './screens/gacha';
import { battleHudKey, renderBattleHudHtml, type BattleHudOpts } from './ui/dom/battleHud';
import {
  renderTitleDom, renderHubDom, renderPartyDom, renderCollectionDom,
  renderHeroDetailDom, renderGachaDom, renderMapDom, renderShopDom, renderEventDom,
  renderRewardModalDom, renderEndModalDom,
} from './ui/dom/shellScreens';
import { PARTY } from '../config/battle';

const stageWrap = document.getElementById('stage-wrap') as HTMLDivElement;
const stageCanvas = document.getElementById('stage3d') as HTMLCanvasElement;
const fxCanvas = document.getElementById('fx-layer') as HTMLCanvasElement;
fxCanvas.width = VIEW_W;
fxCanvas.height = VIEW_H;
const fxCtx = fxCanvas.getContext('2d')!;
const uiRoot = document.getElementById('ui-root') as HTMLDivElement;

// 将 1280×720 虚拟画布精准等比缩放到 #stage-wrap，保证所有分辨率下排版 100% 像素一致
function syncUiScale(): void {
  const rect = stageWrap.getBoundingClientRect();
  if (rect.width > 0) {
    uiRoot.style.transform = `scale(${rect.width / VIEW_W})`;
  }
}
syncUiScale();
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(syncUiScale).observe(stageWrap);
} else {
  window.addEventListener('resize', syncUiScale);
}

type Screen = 'title' | 'hub' | 'party' | 'collection' | 'hero' | 'gacha' | 'map' | 'shop' | 'event' | 'battle' | 'reward' | 'end';

let save: MetaSave = defaultSave();
let savedRun: RunState | null = null;
let assets: Assets | null = null;
let portraits: PortraitCache | null = null;
let stageReady = false;
let screen: Screen = 'title';
let helpOpen = false;
let showcaseOpen = false;
let run: RunState | null = null;
let state: BattleState | null = null;
let rewards: RelicDef[] = [];
let endSummary: RunSummary | null = null;
let endedAt: number | null = null;
let prev: BattleState | null = null;
let selectedHero: string | null = null;
let heroViewId: string | null = null;
let transferOpen = false;
let colTab: CollectionTab = 'heroes';
let gachaView: GachaView = emptyGachaView();

// 战斗体验增强状态（演出队列、自动战斗、倍速、暂停/遗物/里程碑/音量弹窗、行动轴悬停预测、地图临阵换位）
let autoBattle = false;
let fastMode = false;
let pauseOpen = false;
let relicsOpen = false;
let milestonesOpen = false;
let audioOpen = false;
let abandonConfirm = false;
let selectedMapHero: string | null = null;
let previewAction: string | null = null;
let busy = false;
let turnTimer: number | null = null;

// DOM 按需更新缓存（避免每帧重建 DOM 破坏 Hover 与动画）
let lastUiKey = '';
let uiDirty = true;
let toastText = '';
let toastTimer: number | null = null;
let cutinTimer: number | null = null;
let chapterTimer: number | null = null;
let lastAnnouncedZone = -1;

const ZONE_CHAPTERS: { cn: string; en: string; floors: string }[] = [
  { cn: '第一区域 · 黄昏石殿', en: 'ACT I · TWILIGHT SANCTUARY', floors: '1 – 5 F' },
  { cn: '第二区域 · 冷月回廊', en: 'ACT II · MOONLIT CLOISTER', floors: '6 – 10 F' },
  { cn: '第三区域 · 熔岩地脉', en: 'ACT III · VOLCANIC CORE', floors: '11 – 15 F' },
  { cn: '终焉区域 · 深渊星穹', en: 'FINAL ACT · ABYSSAL APEX', floors: '16 – 20 F' },
];

function maybeAnnounceZone(floor: number): void {
  const z = Math.min(3, Math.max(0, Math.floor((floor - 1) / 5)));
  if (z === lastAnnouncedZone) return;
  lastAnnouncedZone = z;
  const ch = ZONE_CHAPTERS[z];
  uiRoot.querySelector('.chapter-banner')?.remove();
  if (chapterTimer !== null) window.clearTimeout(chapterTimer);
  const el = document.createElement('div');
  el.className = 'chapter-banner';
  el.innerHTML = `
    <div class="cb-en">${ch.en} · ${ch.floors}</div>
    <div class="cb-line"></div>
    <div class="cb-cn">${ch.cn}</div>`;
  uiRoot.appendChild(el);
  chapterTimer = window.setTimeout(() => {
    el.remove();
    chapterTimer = null;
  }, 2400);
}

function showCutIn(heroId: string, title: string, sub: string, color: string): void {
  if (!portraits) return;
  const hero = PARTY[heroId];
  const src = portraits.busts[heroId] ?? portraits.chars[heroId];
  if (!hero || !src) return;
  uiRoot.querySelector('.cutin-layer')?.remove();
  if (cutinTimer !== null) window.clearTimeout(cutinTimer);

  const el = document.createElement('div');
  el.className = 'cutin-layer';
  el.innerHTML = `
    <div class="cutin-band" style="--cutin-col:${color}">
      <div class="cutin-bust"><img class="${portraits.hasArt[heroId] ? 'art-img' : 'pixel-img'}" src="${src}" alt=""></div>
      <div class="cutin-text">
        <div class="ct-sub">${sub}</div>
        <div class="ct-main">${title}</div>
        <div class="ct-hero">${hero.name} · ${hero.cls}</div>
      </div>
    </div>`;
  uiRoot.appendChild(el);
  cutinTimer = window.setTimeout(() => {
    el.remove();
    cutinTimer = null;
  }, 800);
}

function showBossCutIn(enemyId: string, title: string, sub: string, color = '#ff6b5e'): void {
  if (!portraits) return;
  const cfg = state?.boss.cfg;
  const src = portraits.enemyBusts[enemyId] ?? portraits.enemies[enemyId] ?? portraits.boss;
  if (!cfg || !src) return;
  uiRoot.querySelector('.cutin-layer')?.remove();
  if (cutinTimer !== null) window.clearTimeout(cutinTimer);

  const el = document.createElement('div');
  el.className = 'cutin-layer';
  el.innerHTML = `
    <div class="cutin-band boss-cutin" style="--cutin-col:${color}">
      <div class="cutin-text" style="text-align:right">
        <div class="ct-sub">${sub}</div>
        <div class="ct-main">${title}</div>
        <div class="ct-hero">${cfg.name}${cfg.title ? ` · ${cfg.title}` : ''}</div>
      </div>
      <div class="cutin-bust boss-bust"><img class="${portraits.hasEnemyArt[enemyId] ? 'art-img' : 'pixel-img'}" src="${src}" alt=""></div>
    </div>`;
  uiRoot.appendChild(el);
  cutinTimer = window.setTimeout(() => {
    el.remove();
    cutinTimer = null;
  }, 950);
}

const fx = new FxLayer();
const nowSec = () => performance.now() / 1000;
const persist = () => writeSave(save);
const hudOf = (): RunHud | undefined =>
  run ? { floor: run.floor, total: TOWER_TOTAL, relicCount: run.relics.length } : undefined;
const markUiDirty = (): void => { uiDirty = true; };

function battleOpts(): BattleHudOpts {
  return {
    hud: hudOf(),
    relicIds: run?.relics ?? [],
    autoBattle,
    fastMode,
    muted: sfx.muted,
    bgmVol: sfx.bgmVol,
    sfxVol: sfx.sfxVol,
    paused: pauseOpen,
    relicsOpen,
    previewAction,
    busy,
  };
}

function clearTurnQueue(): void {
  if (turnTimer !== null) {
    window.clearTimeout(turnTimer);
    turnTimer = null;
  }
  busy = false;
}

function syncAtmosphere(): void {
  // 场景光影主题（每 5 层切换一次氛围）
  if (run && (screen === 'map' || screen === 'shop' || screen === 'battle' || screen === 'reward' || screen === 'end')) {
    setStageBiome(run.floor);
  } else {
    setStageBiome(1);
  }
  // 4 套古典交响 BGM 主题联动 + 战斗动态情绪强度
  if (screen === 'battle' && state) {
    const isBoss = run?.node === 'elite' || run?.node === 'boss' || (run?.floor ?? 0) % 5 === 0;
    sfx.setBgm(isBoss ? 'battle_boss' : 'battle_normal');
    const lowBoss = state.boss.hp / state.boss.maxHp < 0.35 || state.boss.spdMul > 1;
    const inCombo = state.boss.comboState !== 'none';
    sfx.setIntensity(lowBoss ? 1 : inCombo ? 0.7 : 0.15);
  } else if (screen === 'map' || screen === 'shop') {
    sfx.setIntensity(0);
    sfx.setBgm('sanctum_map');
  } else if (screen === 'title' || screen === 'hub' || screen === 'party' || screen === 'collection' || screen === 'hero' || screen === 'gacha') {
    sfx.setIntensity(0);
    sfx.setBgm('title_hub');
  }
}

function showToast(msg: string): void {
  toastText = msg;
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  renderToastNode();
  toastTimer = window.setTimeout(() => {
    toastText = '';
    toastTimer = null;
    renderToastNode();
  }, 2400);
}

function renderToastNode(): void {
  let el = uiRoot.querySelector<HTMLDivElement>('.octo-toast');
  if (!toastText) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.className = 'octo-panel octo-toast';
    uiRoot.appendChild(el);
  }
  el.textContent = toastText;
}

function snapshot(s: BattleState): BattleState {
  return JSON.parse(JSON.stringify(s));
}

function tryAwardMilestone(id: string): void {
  const got = claimMilestone(save, id);
  if (got) {
    persist();
    sfx.coin();
    showToast(`◆ 里程碑达成：${got.title}（+${got.dust} 星尘）`);
  }
}

function emitFx(): { heavy: boolean } {
  if (!state) return { heavy: false };
  const events = diffEvents(prev, state);
  let attacked = false, magicAtk = false, buffed = false, bossAtk = false, hitBoss = false, hurtP = false, healed = false;
  let combo: string | null = null, smashed = false, bursted = false, switched = false, died = false;
  let actorForCutIn = prev?.activeUnitId ?? state.activeUnitId ?? '';
  for (const e of events) {
    if (e.kind === 'attack') {
      actorForCutIn = e.unitId;
      if (e.style === 'magic') magicAtk = true;
      else attacked = true;
    }
    else if (e.kind === 'buff') buffed = true;
    else if (e.kind === 'bossAttack') bossAtk = true;
    else if (e.kind === 'damage') { if (e.targetId === 'boss') hitBoss = true; else hurtP = true; }
    else if (e.kind === 'heal') { if (e.amount >= 140) healed = true; }
    else if (e.kind === 'combo') combo = e.tag;
    else if (e.kind === 'smash') smashed = true;
    else if (e.kind === 'burst') { bursted = true; if (e.unitId) actorForCutIn = e.unitId; }
    else if (e.kind === 'switch') { switched = true; actorForCutIn = e.inId; }
    else if (e.kind === 'death') died = true;
  }
  if (magicAtk) sfx.magic();
  else if (attacked) sfx.attack();
  if (buffed && !bursted) sfx.buff();
  if (bossAtk) sfx.bossAttack();
  if (hitBoss) sfx.hitBoss();
  if (hurtP) sfx.hurt();
  if (healed) sfx.heal();
  if (combo) sfx.comboTag(combo);
  if (smashed) {
    sfx.smash();
    tryAwardMilestone('first_smash');
    if (actorForCutIn) showCutIn(actorForCutIn, '落 地 追 击 ！', 'CHAIN FINISHER · 四重连携终结', '#cf9eff');
  }
  if (bursted) {
    sfx.burst();
    if (actorForCutIn) showCutIn(actorForCutIn, '星 辉 连 携 ！', 'ASTRAL OVERDRIVE · 瞬发追击', '#f3ce74');
  }
  if (switched) sfx.switchIn();
  if (died) sfx.death();

  // 关底 Boss 50% HP 二阶段觉醒 Cut-In + 冲击波演出
  const phase2JustTriggered = (prev?.boss.phase ?? 1) === 1 && state.boss.phase === 2;
  if (phase2JustTriggered) {
    const p2 = BOSS_PHASE2[state.boss.cfg.id];
    if (p2) {
      sfx.smash();
      showBossCutIn(state.boss.cfg.id, `${p2.title} ！`, `PHASE II · ${p2.cry}`, p2.color);
    }
  }

  const tNow = nowSec();
  fx.push(events, tNow, id => posOf(state!, id));
  triggerStageVfx(events, state, tNow);
  if (phase2JustTriggered) triggerStageVfx([{ kind: 'smash' }], state, tNow);
  prev = snapshot(state);
  syncAtmosphere();
  markUiDirty();
  return { heavy: Boolean(smashed || combo || bursted || phase2JustTriggered) };
}

function persistRunNow(): void {
  if (run) {
    saveActiveRun(run);
    savedRun = loadActiveRun();
  }
}

function startRun(): void {
  clearTurnQueue();
  lastAnnouncedZone = -1;
  save.runs += 1;
  persist();
  run = newRun({ party: partyFromOrder(save.partyOrder, save.levels, save.classes), extraMods: starBonusMods(save) });
  state = null;
  endSummary = null;
  abandonConfirm = false;
  fx.reset();
  screen = 'map';
  persistRunNow();
  syncAtmosphere();
  markUiDirty();
  maybeAnnounceZone(run.floor);
}

function resumeSavedRun(): void {
  const loaded = loadActiveRun();
  if (!loaded) {
    startRun();
    return;
  }
  clearTurnQueue();
  lastAnnouncedZone = -1;
  run = loaded;
  state = null;
  endSummary = null;
  abandonConfirm = false;
  fx.reset();
  screen = run.phase === 'event' ? 'event' : run.phase === 'shop' ? 'shop' : 'map';
  syncAtmosphere();
  markUiDirty();
  maybeAnnounceZone(run.floor);
  showToast(`已恢复第 ${run.floor} 层进度`);
}

function enterBattle(): void {
  if (!run) return;
  clearTurnQueue();
  state = battleOf(run);
  const eid = state.boss.cfg.id;
  if (!save.enemiesSeen.includes(eid)) {
    save.enemiesSeen.push(eid);
    persist();
  }
  prev = null;
  endedAt = null;
  pauseOpen = false;
  relicsOpen = false;
  previewAction = null;
  fx.reset();
  clearStageVfx();
  // 推进到首个行动事件（如果是 Boss 先动也走演出节奏）
  screen = 'battle';
  syncAtmosphere();
  prev = snapshot(state);
  markUiDirty();
  if (run.node === 'boss' || run.node === 'elite' || run.floor % 5 === 0) {
    const isApex = run.floor >= TOWER_TOTAL;
    showBossCutIn(
      eid,
      isApex ? '塔 顶 决 战 ！' : run.node === 'elite' ? '精 英 强 敌 ！' : '守 关 强 敌 ！',
      isApex ? 'APEX SOVEREIGN · 终局之战' : `FLOOR ${run.floor} · 威压降临`,
      isApex ? '#e0589c' : '#ff6b5e',
    );
  }
  advanceTurnQueue(90);
}

function saveAndReturnHub(): void {
  clearTurnQueue();
  if (run) {
    saveActiveRun(run);
    savedRun = loadActiveRun();
  }
  run = null;
  state = null;
  abandonConfirm = false;
  pauseOpen = false;
  screen = 'hub';
  syncAtmosphere();
  markUiDirty();
  showToast('进度已暂存，随时可断点续玩');
}

function abandonRun(msg?: string): void {
  clearTurnQueue();
  clearActiveRun();
  savedRun = null;
  run = null;
  state = null;
  endSummary = null;
  abandonConfirm = false;
  pauseOpen = false;
  screen = 'hub';
  syncAtmosphere();
  markUiDirty();
  if (msg) showToast(msg);
}

function goHub(): void {
  clearTurnQueue();
  clearActiveRun();
  savedRun = null;
  run = null;
  state = null;
  endSummary = null;
  rewards = [];
  screen = 'hub';
  syncAtmosphere();
  markUiDirty();
}

/** 动作演出推进队列：在玩家攻击与 Boss 反击之间插入真实停顿，让每次出手清晰可读 */
function advanceTurnQueue(delayMs: number): void {
  if (turnTimer !== null) window.clearTimeout(turnTimer);
  busy = true;
  markUiDirty();
  const scaled = Math.max(40, Math.round(delayMs * (fastMode ? 0.5 : 1)));
  turnTimer = window.setTimeout(() => {
    turnTimer = null;
    if (screen !== 'battle' || !state) {
      busy = false;
      return;
    }
    if (pauseOpen) {
      advanceTurnQueue(160);
      return;
    }
    const kind = stepOnce(state);
    const { heavy } = emitFx();
    if (kind === 'boss') {
      // Boss 刚打出一招：留足 340ms 展示招式横幅与受击动画，再推进下一行动者
      advanceTurnQueue(heavy ? 440 : 340);
      return;
    }
    busy = false;
    markUiDirty();
    if (kind === 'player' && autoBattle && state.activeUnitId && state.result === 'ongoing') {
      scheduleAutoTurn();
    }
  }, scaled);
}

function scheduleAutoTurn(): void {
  if (!autoBattle || busy || pauseOpen || screen !== 'battle' || !state?.activeUnitId || state.result !== 'ongoing') return;
  if (turnTimer !== null) window.clearTimeout(turnTimer);
  const wait = fastMode ? 120 : 240;
  turnTimer = window.setTimeout(() => {
    turnTimer = null;
    if (!autoBattle || busy || pauseOpen || screen !== 'battle' || !state?.activeUnitId || state.result !== 'ongoing') return;
    const uid = state.activeUnitId;
    act(() => autoPlayerAction(state!, uid));
  }, wait);
}

function act(fn: () => void): void {
  if (screen !== 'battle' || !state || state.result !== 'ongoing' || !state.activeUnitId || busy || pauseOpen) return;
  try {
    fn();
  } catch (e) {
    console.warn('指令被拒绝:', e);
    sfx.deny();
    return;
  }
  previewAction = null;
  const { heavy } = emitFx();
  if (state.result !== 'ongoing') {
    busy = false;
    return;
  }
  // 如果行动结束（activeUnitId 已清空），经由演出停顿进入下一步（Boss 反击或下一英雄）
  if (state.activeUnitId === null) {
    advanceTurnQueue(heavy ? 360 : 260);
  }
}

function useSkillByKey(idx: number): void {
  if (!state?.activeUnitId) return;
  const u = state.units.find(x => x.cfg.id === state!.activeUnitId)!;
  const skillId = u.cfg.skills[idx];
  const ok = availableActions(state, u.cfg.id).some(a => a.type === 'skill' && a.skillId === skillId);
  if (ok) act(() => playerAttack(state!, u.cfg.id, skillId));
  else sfx.deny();
}

function chooseReward(i: number): void {
  if (screen !== 'reward' || !run) return;
  const r = rewards[i];
  if (!r) return;
  if (!save.relicsSeen.includes(r.id)) save.relicsSeen.push(r.id);
  sfx.coin();
  advanceFloor(run, r.id);
  persist();
  persistRunNow();
  rewards = [];
  screen = 'map';
  syncAtmosphere();
  markUiDirty();
  maybeAnnounceZone(run.floor);
}

function pickNode(kind: NodeKind): void {
  if (!run || screen !== 'map' || abandonConfirm) return;
  const out = chooseNode(run, kind);
  if (!out) return;
  if (out.relicId) sfx.coin();
  if (out.relicId && !save.relicsSeen.includes(out.relicId)) save.relicsSeen.push(out.relicId);
  persist();
  if (out.battle) {
    persistRunNow();
    enterBattle();
  } else if (out.shop) {
    screen = 'shop';
    persistRunNow();
    syncAtmosphere();
    markUiDirty();
  } else if (out.event) {
    screen = 'event';
    persistRunNow();
    syncAtmosphere();
    markUiDirty();
  } else {
    persistRunNow();
    syncAtmosphere();
    markUiDirty();
    maybeAnnounceZone(run.floor);
    if (out.message) showToast(out.message);
  }
}

function pickEventOption(optionIdx: number): void {
  if (!run || screen !== 'event') return;
  const out = resolveEventChoice(run, optionIdx);
  if (!out) {
    sfx.deny();
    showToast('金币不足，无法选择此项');
    return;
  }
  if (out.relicId) {
    sfx.coin();
    if (!save.relicsSeen.includes(out.relicId)) save.relicsSeen.push(out.relicId);
    persist();
  }
  persistRunNow();
  screen = 'map';
  syncAtmosphere();
  markUiDirty();
  maybeAnnounceZone(run.floor);
  showToast(out.message);
}

function doPull(times: number): void {
  const results = pullHeroes(save, times);
  if (!results) {
    showToast('星尘不足，先去爬塔赚取星尘吧');
    return;
  }
  persist();
  sfx.pull();
  gachaView = { results, start: nowSec(), skipped: false };
  markUiDirty();
}

function checkFloorMilestones(clearedFloor: number): void {
  if (clearedFloor >= 5) tryAwardMilestone('floor_5');
  if (clearedFloor >= 10) tryAwardMilestone('floor_10');
  if (clearedFloor >= 15) tryAwardMilestone('floor_15');
  if (clearedFloor >= 20) tryAwardMilestone('floor_20');
}

function updateScreens(now: number): void {
  if (screen !== 'battle' || !state || state.result === 'ongoing') return;
  if (endedAt === null) {
    clearTurnQueue();
    endedAt = now + 1.05;
    if (state.result === 'win') sfx.victory();
    else sfx.defeat();
    markUiDirty();
    return;
  }
  if (now < endedAt) return;
  endedAt = null;
  if (!run) return;
  const clearedFloor = run.floor;
  const wonBattle = state.result === 'win';
  settleBattle(run, state);
  if (wonBattle) checkFloorMilestones(clearedFloor);

  if (run.phase === 'reward') {
    rewards = currentRewards(run);
    if (rewards.length === 0) {
      skipReward(run);
      persistRunNow();
      showToast('遗物已集齐，全员回复 20% HP');
      screen = 'map';
    } else {
      screen = 'reward';
    }
  } else {
    endSummary = finishRun(save, run);
    clearActiveRun();
    savedRun = null;
    if (endSummary.levelsGained > 0) sfx.levelup();
    persist();
    screen = 'end';
  }
  syncAtmosphere();
  markUiDirty();
}

function cycleHero(dir: number): void {
  if (!heroViewId) return;
  const ids = Object.keys(PARTY);
  const i = ids.indexOf(heroViewId);
  heroViewId = ids[(i + dir + ids.length) % ids.length];
  transferOpen = false;
  markUiDirty();
}

function handleAction(id: string): void {
  if (id === 'enter') { showcaseOpen = false; screen = 'hub'; syncAtmosphere(); markUiDirty(); return; }
  if (id === 'showcase') { showcaseOpen = true; helpOpen = false; markUiDirty(); return; }
  if (id === 'closeShowcase') { showcaseOpen = false; markUiDirty(); return; }
  if (id === 'help') { helpOpen = true; markUiDirty(); return; }
  if (id === 'closeHelp') { helpOpen = false; markUiDirty(); return; }
  if (id === 'back') {
    if (screen === 'hub') screen = 'title';
    else if (screen === 'hero') {
      if (transferOpen) transferOpen = false;
      else screen = 'collection';
    } else if (screen === 'gacha' && gachaView.results) gachaView = emptyGachaView();
    else if (screen === 'shop') { if (run) { leaveShop(run); persistRunNow(); screen = 'map'; } }
    else if (screen !== 'map') screen = 'hub';
    syncAtmosphere();
    markUiDirty();
    return;
  }
  if (id === 'prev') { cycleHero(-1); return; }
  if (id === 'next') { cycleHero(1); return; }
  if (id === 'nav:resume') { resumeSavedRun(); return; }
  if (id === 'nav:tower') { startRun(); return; }
  if (id === 'nav:party') { selectedHero = null; screen = 'party'; markUiDirty(); return; }
  if (id === 'nav:collection') { screen = 'collection'; markUiDirty(); return; }
  if (id === 'nav:gacha') { gachaView = emptyGachaView(); screen = 'gacha'; markUiDirty(); return; }

  if (id.startsWith('heroinfo:')) { heroViewId = id.slice(9); transferOpen = false; screen = 'hero'; markUiDirty(); return; }
  if (id === 'transfer') { transferOpen = true; markUiDirty(); return; }
  if (id === 'tclose') { transferOpen = false; markUiDirty(); return; }
  if (id.startsWith('tclass:')) {
    if (!heroViewId) return;
    const tid = id.slice(7);
    if (doTransfer(save, heroViewId, tid)) {
      persist();
      sfx.transferSfx();
      transferOpen = false;
      markUiDirty();
      showToast(`${PARTY[heroViewId].name} 转职为「${tid}」`);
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
    markUiDirty();
    return;
  }
  if (id === 'party:reset') {
    save.partyOrder = defaultOrder();
    selectedHero = null;
    persist();
    markUiDirty();
    return;
  }
  if (id.startsWith('tab:')) { colTab = id.slice(4) as CollectionTab; markUiDirty(); return; }

  if (id === 'pull:1') { doPull(1); return; }
  if (id === 'pull:10') { doPull(10); return; }
  if (id === 'skip') { gachaView.skipped = true; markUiDirty(); return; }
  if (id === 'close') { gachaView = emptyGachaView(); markUiDirty(); return; }

  // 地图内临阵互换英雄站位
  if (id.startsWith('maphero:')) {
    if (!run || screen !== 'map') return;
    const hid = id.slice(8);
    if (selectedMapHero === null) selectedMapHero = hid;
    else if (selectedMapHero === hid) selectedMapHero = null;
    else {
      if (swapRunParty(run, selectedMapHero, hid)) {
        persistRunNow();
        showToast('已临阵调整前卫/后备站位');
      }
      selectedMapHero = null;
    }
    markUiDirty();
    return;
  }

  // 大厅里程碑 & 音量设置弹窗
  if (id === 'toggle:milestones') { milestonesOpen = !milestonesOpen; audioOpen = false; markUiDirty(); return; }
  if (id === 'toggle:audio') { audioOpen = !audioOpen; milestonesOpen = false; markUiDirty(); return; }

  // 地图/战斗防误触放弃与暂存
  if (id === 'map:saveHub') { selectedMapHero = null; saveAndReturnHub(); return; }
  if (id === 'abandon:ask') { abandonConfirm = true; markUiDirty(); return; }
  if (id === 'abandon:cancel') { abandonConfirm = false; markUiDirty(); return; }
  if (id === 'abandon:confirm' || id === 'abandon') { abandonRun('已放弃本轮挑战'); return; }
  if (id.startsWith('node:')) { pickNode(id.slice(5) as NodeKind); return; }

  if (id === 'leave') {
    if (run && screen === 'shop') {
      leaveShop(run);
      persistRunNow();
      screen = 'map';
      syncAtmosphere();
      markUiDirty();
      maybeAnnounceZone(run.floor);
    }
    return;
  }
  if (id === 'shop:relic') {
    if (!run) return;
    const rid = buyShopRelic(run);
    if (rid) {
      sfx.coin();
      if (!save.relicsSeen.includes(rid)) save.relicsSeen.push(rid);
      persist();
      persistRunNow();
      markUiDirty();
      const nm = RELICS.find(r => r.id === rid)?.name ?? rid;
      showToast(`收入镇店遗物「${nm}」`);
    } else {
      sfx.deny();
      showToast('金币不足或已售罄');
    }
    return;
  }
  if (id === 'shop:heal') {
    if (!run) return;
    if (buyShopHeal(run)) {
      sfx.heal();
      persistRunNow();
      markUiDirty();
      showToast('饮用圣泉甘露，全队回复 35% HP');
    } else {
      sfx.deny();
      showToast(run.shopHealed ? '本次进店已休整过' : '金币不足');
    }
    return;
  }
  if (id === 'shop:reroll') {
    if (!run) return;
    if (rerollShopRelic(run)) {
      sfx.coin();
      persistRunNow();
      markUiDirty();
      showToast('已刷新镇店圣遗物');
    } else {
      sfx.deny();
      showToast('金币不足或无更多遗物可刷新');
    }
    return;
  }
  if (id.startsWith('event:')) {
    pickEventOption(Number(id.slice(6)));
    return;
  }
  if (id.startsWith('buy:')) {
    if (!run) return;
    const itemId = id.slice(4);
    if (buyItem(run, itemId)) {
      sfx.coin();
      persistRunNow();
      markUiDirty();
      showToast('已购买，战斗中可直接使用');
    } else {
      sfx.deny();
      showToast(run.shopBought.includes(itemId) ? '本店已售罄' : '金币不足');
    }
    return;
  }

  // 战斗工具栏控制
  if (id === 'toggle:auto') {
    autoBattle = !autoBattle;
    markUiDirty();
    showToast(autoBattle ? '已开启自动战斗（按 F 切回手动）' : '已切换为手动指挥');
    if (autoBattle) scheduleAutoTurn();
    return;
  }
  if (id === 'toggle:speed') {
    fastMode = !fastMode;
    markUiDirty();
    showToast(fastMode ? '演出倍速：2×' : '演出倍速：1×');
    return;
  }
  if (id === 'toggle:mute') {
    const muted = sfx.toggle();
    markUiDirty();
    showToast(muted ? '音乐与音效已关闭' : '音乐与音效已开启');
    return;
  }
  if (id === 'toggle:pause') {
    pauseOpen = !pauseOpen;
    relicsOpen = false;
    markUiDirty();
    if (!pauseOpen && autoBattle) scheduleAutoTurn();
    return;
  }
  if (id === 'toggle:relics') {
    relicsOpen = !relicsOpen;
    pauseOpen = false;
    markUiDirty();
    return;
  }

  // 战斗指令与浮层动作
  if (id === 'end:hub') { goHub(); return; }
  if (id.startsWith('reward:')) { chooseReward(Number(id.slice(7))); return; }
  if (screen === 'battle' && state?.activeUnitId) {
    const uid = state.activeUnitId;
    if (id === 'battle:basic') act(() => playerAttack(state!, uid, null));
    else if (id.startsWith('battle:skill:')) act(() => playerAttack(state!, uid, id.slice(13)));
    else if (id.startsWith('battle:item:')) act(() => useItem(state!, uid, id.slice(12)));
    else if (id === 'battle:switch') act(() => doSwitch(state!, uid));
    else if (id === 'battle:burst') act(() => useComboBurst(state!, uid));
  }
}

// ---------- 输入事件 ----------

stageWrap.addEventListener('pointerdown', () => {
  sfx.unlock();
  syncAtmosphere();
});
stageWrap.addEventListener('pointermove', ev => {
  const rect = stageWrap.getBoundingClientRect();
  const nx = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
  const ny = ((ev.clientY - rect.top) / rect.height) * 2 - 1;
  setStagePointer(nx, ny);
});
stageWrap.addEventListener('pointerleave', () => setStagePointer(0, 0));

uiRoot.addEventListener('click', ev => {
  const target = (ev.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]');
  if (!target) return;
  if (target instanceof HTMLButtonElement && target.disabled) return;
  const action = target.dataset.action;
  if (!action) return;
  sfx.unlock();
  sfx.ui();
  handleAction(action);
});

// 独立调节 BGM / SFX 音量滑块（原地更新数值文本，不触发整树 DOM 重建打断拖拽）
uiRoot.addEventListener('input', ev => {
  const el = ev.target as HTMLInputElement | null;
  if (!el || !el.dataset.vol) return;
  sfx.unlock();
  const v = Number(el.value) / 100;
  if (el.dataset.vol === 'bgm') sfx.setBgmVol(v);
  else if (el.dataset.vol === 'sfx') sfx.setSfxVol(v);
  const label = uiRoot.querySelector<HTMLElement>(`[data-vol-val="${el.dataset.vol}"]`);
  if (label) label.textContent = `${Math.round(v * 100)}%`;
});

// 悬停技能卡时仅局部更新右上角「行动顺序轴」，避免整树重建打断按钮 Hover 动效
function updateTimelinePreview(nextPreview: string | null): void {
  if (previewAction === nextPreview) return;
  previewAction = nextPreview;
  if (screen !== 'battle' || !state || !portraits) return;
  const tl = uiRoot.querySelector('.b-timeline');
  if (!tl) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = renderBattleHudHtml(state, portraits, battleOpts());
  const nextTl = tmp.querySelector('.b-timeline');
  if (nextTl) tl.innerHTML = nextTl.innerHTML;
  lastUiKey = computeUiKey();
}

uiRoot.addEventListener('mouseover', ev => {
  if (screen !== 'battle' || busy) return;
  const card = (ev.target as HTMLElement | null)?.closest<HTMLElement>('[data-preview]');
  if (!card || (card instanceof HTMLButtonElement && card.disabled)) {
    if (previewAction !== null) updateTimelinePreview(null);
    return;
  }
  updateTimelinePreview(card.dataset.preview ?? null);
});
uiRoot.addEventListener('mouseleave', () => {
  if (previewAction !== null) updateTimelinePreview(null);
});

window.addEventListener('keydown', ev => {
  sfx.unlock();
  syncAtmosphere();
  const k = ev.key.toLowerCase();
  if (k === 'm') {
    const muted = sfx.toggle();
    markUiDirty();
    showToast(muted ? '音乐与音效已关闭' : '音乐与音效已开启');
    return;
  }
  if (screen === 'title') {
    if (showcaseOpen) { showcaseOpen = false; markUiDirty(); return; }
    if (helpOpen) { helpOpen = false; markUiDirty(); return; }
    if (k === 'c') { showcaseOpen = true; markUiDirty(); return; }
    if (k === 'enter' || k === ' ') { screen = 'hub'; syncAtmosphere(); markUiDirty(); }
    return;
  }
  if (k === 'escape') {
    if (screen === 'hub') {
      if (milestonesOpen || audioOpen) { milestonesOpen = false; audioOpen = false; markUiDirty(); return; }
      screen = 'title'; markUiDirty();
    }
    else if (screen === 'party' || screen === 'collection') { screen = 'hub'; markUiDirty(); }
    else if (screen === 'hero') {
      if (transferOpen) transferOpen = false;
      else screen = 'collection';
      markUiDirty();
    } else if (screen === 'gacha') {
      if (gachaView.results) gachaView = emptyGachaView();
      else screen = 'hub';
      markUiDirty();
    } else if (screen === 'shop') {
      if (run) { leaveShop(run); persistRunNow(); screen = 'map'; syncAtmosphere(); markUiDirty(); }
    } else if (screen === 'map') {
      abandonConfirm = !abandonConfirm;
      markUiDirty();
    } else if (screen === 'battle') {
      if (relicsOpen) relicsOpen = false;
      else pauseOpen = !pauseOpen;
      markUiDirty();
      if (!pauseOpen && autoBattle) scheduleAutoTurn();
    }
    return;
  }
  if (screen === 'gacha') {
    if (gachaView.results) {
      if (k === 'enter' || k === ' ') {
        if (gachaView.skipped) gachaView = emptyGachaView();
        else gachaView.skipped = true;
        markUiDirty();
      }
      return;
    }
    if (k === '1') doPull(1);
    else if (k === '2') doPull(10);
    return;
  }
  if (screen === 'map' && run && !abandonConfirm) {
    const idx = Number(k) - 1;
    if (idx >= 0 && idx < run.nodes.length) pickNode(run.nodes[idx]);
    return;
  }
  if (screen === 'event' && run) {
    const idx = Number(k) - 1;
    if (idx >= 0 && idx < 4) pickEventOption(idx);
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
  if (screen !== 'battle') return;
  if (k === 'f') { handleAction('toggle:auto'); return; }
  if (k === 'x') { handleAction('toggle:speed'); return; }
  if (pauseOpen || relicsOpen || !state?.activeUnitId || busy) return;

  const id = state.activeUnitId;
  if (k === '1' || k === '2' || k === '3') useSkillByKey(Number(k) - 1);
  else if (k === '4' || k === '5' || k === '6') {
    const owned = ITEMS.filter(it => (state!.items[it.id] ?? 0) > 0).map(it => it.id);
    const itemId = owned[Number(k) - 4];
    if (itemId) act(() => useItem(state!, id, itemId));
  } else if (k === 'a') act(() => playerAttack(state!, id, null));
  else if (k === 'q') {
    if (state.comboPoints >= 1) act(() => useComboBurst(state!, id));
    else sfx.deny();
  } else if (k === 's') {
    const ok = availableActions(state, id).some(a => a.type === 'switch');
    if (ok) act(() => doSwitch(state!, id));
    else sfx.deny();
  }
});

// ---------- DOM 同步与 60fps 主循环 ----------

function computeUiKey(): string {
  if (screen === 'battle' && state) return `battle:${battleHudKey(state, battleOpts())}`;
  if (screen === 'reward' && state && run) return `reward:${run.floor}:${rewards.map(r => r.id).join(',')}:${battleHudKey(state, battleOpts())}`;
  if (screen === 'end' && run && endSummary) return `end:${run.floor}:${run.phase}:${endSummary.dustGained}`;
  if (screen === 'title') return `title:${helpOpen ? 1 : 0}:${showcaseOpen ? 1 : 0}:${save.bestFloor}:${save.clears}:${save.dust}`;
  if (screen === 'hub') return `hub:${save.dust}:${save.bestFloor}:${save.runs}:${save.pulls}:${save.relicsSeen.length}:${save.enemiesSeen.length}:${save.milestones?.length ?? 0}:${savedRun?.floor ?? 0}:${milestonesOpen ? 1 : 0}:${audioOpen ? 1 : 0}:${sfx.muted ? 1 : 0}`;
  if (screen === 'party') return `party:${selectedHero ?? ''}:${save.partyOrder.join(',')}`;
  if (screen === 'collection') return `col:${colTab}:${save.relicsSeen.length}:${save.enemiesSeen.length}:${Object.values(save.classes).join(',')}`;
  if (screen === 'hero') return `hero:${heroViewId ?? ''}:${transferOpen ? 1 : 0}:${save.classes[heroViewId ?? ''] ?? ''}`;
  if (screen === 'gacha') return `gacha:${save.dust}:${save.pulls}:${save.pity ?? 0}:${gachaView.results?.length ?? 0}:${gachaView.skipped ? 1 : 0}`;
  if (screen === 'map' && run) {
    const orderKey = Object.values(run.party).map(c => `${c.id}:${c.front ? 1 : 0}:${c.slot}`).join(',');
    return `map:${run.floor}:${run.gold}:${run.relics.length}:${run.nodes.join(',')}:${Object.values(run.hp).join(',')}:${abandonConfirm ? 1 : 0}:${selectedMapHero ?? ''}:${orderKey}`;
  }
  if (screen === 'shop' && run) return `shop:${run.gold}:${run.shopBought.join(',')}:${run.shopRelicId ?? ''}:${run.shopHealed ? 1 : 0}:${Object.values(run.items).join(',')}`;
  if (screen === 'event' && run) return `event:${run.floor}:${run.activeEventId ?? ''}:${run.gold}:${run.relics.length}`;
  return screen;
}

function syncDom(): void {
  if (!portraits) return;
  const key = computeUiKey();
  if (!uiDirty && key === lastUiKey) return;
  uiDirty = false;
  lastUiKey = key;

  let html = '';
  if (screen === 'battle' && state) {
    html = renderBattleHudHtml(state, portraits, battleOpts());
  } else if (screen === 'reward' && state && run) {
    html = renderBattleHudHtml(state, portraits, battleOpts()) + renderRewardModalDom(run, rewards);
  } else if (screen === 'end' && state && run && endSummary) {
    html = renderBattleHudHtml(state, portraits, battleOpts()) + renderEndModalDom(run, endSummary, save, portraits);
  } else if (screen === 'title') {
    html = renderTitleDom(save, helpOpen, showcaseOpen);
  } else if (screen === 'hub') {
    html = renderHubDom(save, portraits, {
      savedRun, milestonesOpen, audioOpen,
      muted: sfx.muted, bgmVol: sfx.bgmVol, sfxVol: sfx.sfxVol,
    });
  } else if (screen === 'party') {
    html = renderPartyDom(save, portraits, selectedHero);
  } else if (screen === 'collection') {
    html = renderCollectionDom(save, colTab, portraits);
  } else if (screen === 'hero' && heroViewId) {
    html = renderHeroDetailDom(save, heroViewId, portraits, transferOpen);
  } else if (screen === 'gacha') {
    html = renderGachaDom(save, gachaView, portraits);
  } else if (screen === 'map' && run) {
    html = renderMapDom(run, save, portraits, abandonConfirm, selectedMapHero);
  } else if (screen === 'shop' && run) {
    html = renderShopDom(run, save);
  } else if (screen === 'event' && run) {
    html = renderEventDom(run, save);
  }

  const liveCutIn = uiRoot.querySelector('.cutin-layer');
  const liveChapter = uiRoot.querySelector('.chapter-banner');
  uiRoot.innerHTML = html;
  if (liveCutIn) uiRoot.appendChild(liveCutIn);
  if (liveChapter) uiRoot.appendChild(liveChapter);
  renderToastNode();

  // 爬塔地图：自动将当前层平滑滚入可视居中
  if (screen === 'map') {
    uiRoot.querySelector<HTMLElement>('[data-current-floor="1"]')?.scrollIntoView({ block: 'center' });
  }
}

function loop(): void {
  const now = nowSec();
  updateScreens(now);
  if (!stageReady) {
    requestAnimationFrame(loop);
    return;
  }

  if ((screen === 'battle' || screen === 'reward' || screen === 'end') && state) {
    renderBattleStage(fxCtx, state, fx, now);
  } else {
    fxCtx.clearRect(0, 0, VIEW_W, VIEW_H);
    renderShellBackdrop(now, save.partyOrder, screen === 'title' && showcaseOpen);
  }
  syncDom();
  requestAnimationFrame(loop);
}

async function boot(): Promise<void> {
  save = loadSave();
  savedRun = loadActiveRun();
  try {
    assets = await loadAssets();
    portraits = buildPortraitCache(assets);
    await initStage(stageCanvas, assets);
    stageReady = true;
    syncAtmosphere();
    markUiDirty();
  } catch (e) {
    uiRoot.innerHTML = `<div style="padding:40px;color:#ff6b5e;font-size:16px">${String(e)}</div>`;
    return;
  }
  loop();
}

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
    get hits() { return uiRoot.querySelectorAll('[data-action]').length; },
    get levels() { return Object.fromEntries(Object.entries(save.levels).map(([k, v]) => [k, v.lv])); },
    get classes() { return { ...save.classes }; },
    get xp() { return run?.xp ?? 0; },
    get gold() { return run?.gold ?? 0; },
    get nodes() { return run ? [...run.nodes] : []; },
    get autoBattle() { return autoBattle; },
    get fastMode() { return fastMode; },
    get paused() { return pauseOpen; },
    get showcase() { return showcaseOpen; },
    get comboPoints() { return state?.comboPoints ?? 0; },
    giveComboPoints(n: number) { if (state) { state.comboPoints = Math.min(3, state.comboPoints + n); markUiDirty(); } },
    setFloor(f: number) { if (run) { run.floor = f; setStageBiome(f); markUiDirty(); } },
    giveGold(n: number) { if (run) { run.gold += n; markUiDirty(); } },
    get items() { return run ? { ...run.items } : {}; },
    get muted() { return sfx.muted; },
    grantXp(n: number) {
      for (const id of save.partyOrder) addXp(save.levels, id, n, Math.random, save.classes[id]);
      persist();
      markUiDirty();
    },
    forceLose() { if (state && screen === 'battle') { state.result = 'lose'; markUiDirty(); } },
  };
}

boot();
