/**
 * 舞台投影：逻辑坐标(u,v) → 屏幕坐标+缩放（设计规范第3节）。
 * 梯形台面：远边窄、近边宽，近大远小，营造HD-2D斜俯视纵深。
 */
import type { BattleState, Unit } from '../battle/types';

/** 画布逻辑分辨率（Steam标准16:9） */
export const VIEW_W = 1280;
export const VIEW_H = 720;

/** 舞台梯形参数 */
export const STAGE = {
  farY: 300, farW: 620,
  nearY: 470, nearW: 860,
  centerX: VIEW_W / 2,
  farScale: 0.72, nearScale: 1.0,
} as const;

export interface Projected { x: number; y: number; scale: number }

/** u∈[0,1]横向，v∈[0,1]纵深(0=远)。线性插值梯形宽度与缩放 */
export function project(u: number, v: number): Projected {
  const y = STAGE.farY + (STAGE.nearY - STAGE.farY) * v;
  const w = STAGE.farW + (STAGE.nearW - STAGE.farW) * v;
  const x = STAGE.centerX - w / 2 + w * u;
  const scale = STAGE.farScale + (STAGE.nearScale - STAGE.farScale) * v;
  return { x, y, scale };
}

/** 单位站位表（设计规范3节的u/v坐标） */
const FRONT_UV: Record<number, { u: number; v: number }> = {
  0: { u: 0.66, v: 0.30 },
  1: { u: 0.74, v: 0.55 },
  2: { u: 0.82, v: 0.80 },
};
export const BOSS_UV = { u: 0.22, v: 0.55 };

export function unitUV(u: Unit): { u: number; v: number } {
  const base = FRONT_UV[u.cfg.slot];
  if (u.front) return base;
  // 后备：更靠后更靠右，尺寸再×0.8在渲染层处理
  return { u: Math.min(0.97, base.u + 0.10), v: Math.max(0, base.v - 0.12) };
}

export function unitPos(u: Unit): Projected {
  const uv = unitUV(u);
  return project(uv.u, uv.v);
}

export function bossPos(): Projected {
  return project(BOSS_UV.u, BOSS_UV.v);
}

export function posOf(s: BattleState, id: string): Projected {
  if (id === 'boss') return bossPos();
  const u = s.units.find(x => x.cfg.id === id);
  if (!u) throw new Error(`未知单位: ${id}`);
  return unitPos(u);
}