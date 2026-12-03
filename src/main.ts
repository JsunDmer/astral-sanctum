/**
 * Demo入口：加载像素素材 → 装配战斗引擎与渲染层 → 输入处理。
 * 操作：1/2/3技能，A普攻，S切换，R重开；鼠标可点按钮。
 * 事件流：每次状态变更用diffEvents对比快照，驱动动画与特效。
 */
import { PARTY } from '../config/battle';
import { ENEMIES } from '../config/enemies';
import { createBattle } from './battle/state';
import type { BattleState } from './battle/types';
import { stepBattle } from './battle/engine';
import { availableActions, doSwitch, playerAttack } from './battle/actions';
import { render, posOf, VIEW_W, VIEW_H, type Button } from './ui/render';
import { loadAssets, type Assets } from './ui/sprites';
import { buildScene, type SceneLayers } from './ui/scene';
import { diffEvents } from './ui/events';
import { FxLayer } from './ui/fx';

const canvas = document.getElementById('game') as HTMLCanvasElement;
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d')!;

let state = createBattle(PARTY, ENEMIES.ironGuard);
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

/** 执行玩家指令后推进到下一个行动点（等待模式） */
function act(fn: () => void): void {
  if (state.result !== 'ongoing' || !state.activeUnitId) return;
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

function restart(): void {
  state = createBattle(PARTY, ENEMIES.ironGuard);
  prev = null;
  fx.reset();
  stepBattle(state);
  emitFx();
}

window.addEventListener('keydown', ev => {
  const k = ev.key.toLowerCase();
  if (k === 'r') { restart(); return; }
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
  if (assets && scene) buttons = render(ctx, state, assets, scene, fx, nowSec());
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
  stepBattle(state);
  emitFx();
  loop();
}

boot();