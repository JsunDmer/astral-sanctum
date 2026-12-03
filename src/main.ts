/**
 * 入口：爬塔Run流程接线（战斗→三选一遗物→下一层→登顶/失败）。
 * 操作：1/2/3技能，A普攻，S切换；奖励界面 1/2/3 或点击；R 重开整轮。
 * 事件流：每次状态变更用diffEvents对比快照，驱动动画与特效。
 */
import type { BattleState } from './battle/types';
import {
  newRun, battleOf, settleBattle, currentRewards, advanceFloor, type RunState,
} from './run/run';
import { TOWER_TOTAL } from '../config/tower';
import type { RelicDef } from '../config/relics';
import { stepBattle } from './battle/engine';
import { availableActions, doSwitch, playerAttack } from './battle/actions';
import { render, posOf, VIEW_W, VIEW_H, type Button } from './ui/render';
import { drawRewardOverlay, drawEndOverlay, type MenuHit } from './ui/menus';
import { loadAssets, type Assets } from './ui/sprites';
import { buildScene, type SceneLayers } from './ui/scene';
import { diffEvents } from './ui/events';
import { FxLayer } from './ui/fx';

const canvas = document.getElementById('game') as HTMLCanvasElement;
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d')!;

type Screen = 'battle' | 'reward' | 'end';

let run: RunState = newRun();
let state: BattleState = battleOf(run);
let screen: Screen = 'battle';
let rewards: RelicDef[] = [];
let rewardHits: MenuHit[] = [];
let endedAt: number | null = null; // 战斗结束后的缓冲时间戳（留时间看斩杀特效）
let prev: BattleState | null = null;
let buttons: Button[] = [];
const fx = new FxLayer();
let assets: Assets | null = null;
let scene: SceneLayers | null = null;

const nowSec = () => performance.now() / 1000;

/** 状态快照（事件diff用，只需数值字段，JSON克隆足够） */
function snapshot(s: BattleState): BattleState {
  return JSON.parse(JSON.stringify(s));
}

/** 把最近一次状态变更转成视觉事件 */
function emitFx(): void {
  const events = diffEvents(prev, state);
  fx.push(events, nowSec(), id => posOf(state, id));
  prev = snapshot(state);
}

/** 开新的一轮（含从结局界面重开） */
function startNewRun(): void {
  run = newRun();
  startFloor();
}

/** 进入当前层战斗 */
function startFloor(): void {
  state = battleOf(run);
  screen = 'battle';
  rewards = [];
  rewardHits = [];
  endedAt = null;
  prev = null;
  fx.reset();
  stepBattle(state);
  emitFx();
}

/** 执行玩家指令后推进到下一个行动点（等待模式） */
function act(fn: () => void): void {
  if (screen !== 'battle' || state.result !== 'ongoing' || !state.activeUnitId) return;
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
  if (!state.activeUnitId) return;
  const u = state.units.find(x => x.cfg.id === state.activeUnitId)!;
  const skillId = u.cfg.skills[idx];
  const ok = availableActions(state, u.cfg.id).some(a => a.type === 'skill' && a.skillId === skillId);
  if (ok) act(() => playerAttack(state, u.cfg.id, skillId));
}

/** 三选一确认：记录遗物并进入下一层 */
function chooseReward(i: number): void {
  if (screen !== 'reward') return;
  const r = rewards[i];
  if (!r) return;
  advanceFloor(run, r.id);
  startFloor();
}

/** 每帧：战斗分出胜负→停留1.1秒→结算并切换界面 */
function updateScreens(now: number): void {
  if (screen !== 'battle' || state.result === 'ongoing') return;
  if (endedAt === null) { endedAt = now + 1.1; return; }
  if (now < endedAt) return;
  endedAt = null;
  settleBattle(run, state);
  if (run.phase === 'reward') {
    rewards = currentRewards(run);
    screen = 'reward';
  } else {
    screen = 'end';
  }
}

window.addEventListener('keydown', ev => {
  const k = ev.key.toLowerCase();
  if (k === 'r') { startNewRun(); return; }
  if (screen === 'reward') {
    if (k === '1' || k === '2' || k === '3') chooseReward(Number(k) - 1);
    return;
  }
  if (screen === 'end') {
    if (k === 'enter' || k === ' ') startNewRun();
    return;
  }
  if (!state.activeUnitId) return;
  const id = state.activeUnitId;
  if (k === '1' || k === '2' || k === '3') useSkillByKey(Number(k) - 1);
  else if (k === 'a') act(() => playerAttack(state, id, null));
  else if (k === 's') {
    const ok = availableActions(state, id).some(a => a.type === 'switch');
    if (ok) act(() => doSwitch(state, id));
  }
});

canvas.addEventListener('click', ev => {
  const rect = canvas.getBoundingClientRect();
  const mx = (ev.clientX - rect.left) * (canvas.width / rect.width);
  const my = (ev.clientY - rect.top) * (canvas.height / rect.height);
  if (screen === 'end') { startNewRun(); return; }
  if (screen === 'reward') {
    for (let i = 0; i < rewardHits.length; i++) {
      const h = rewardHits[i];
      if (mx >= h.x && mx <= h.x + h.w && my >= h.y && my <= h.y + h.h) { chooseReward(i); return; }
    }
    return;
  }
  for (const b of buttons) {
    if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
      const id = state.activeUnitId!;
      if (b.action === 'basic') act(() => playerAttack(state, id, null));
      else if (b.action === 'skill') act(() => playerAttack(state, id, b.skillId!));
      else act(() => doSwitch(state, id));
      return;
    }
  }
});

function loop(): void {
  const now = nowSec();
  updateScreens(now);
  if (assets && scene) {
    buttons = render(ctx, state, assets, scene, fx, now, {
      floor: run.floor, total: TOWER_TOTAL, relicCount: run.relics.length,
    });
    if (screen === 'reward') {
      buttons = [];
      rewardHits = drawRewardOverlay(ctx, run, rewards, now);
    } else if (screen === 'end') {
      buttons = [];
      drawEndOverlay(ctx, run, now);
    }
  }
  requestAnimationFrame(loop);
}

async function boot(): Promise<void> {
  try {
    assets = await loadAssets();
    scene = buildScene(assets.dungeon);
  } catch (e) {
    ctx.fillStyle = '#ff6b5e';
    ctx.font = '16px sans-serif';
    ctx.fillText(String(e), 40, 60);
    return;
  }
  startFloor();
  loop();
}

// 仅开发态暴露，供Playwright验收脚本读取界面状态（生产构建不包含）
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__dbg = {
    get screen() { return screen; },
    get floor() { return run.floor; },
    get phase() { return run.phase; },
  };
}

boot();
