/**
 * 舞台：HD-2D 低机位真 3D 透视相机 + 单位站位（世界坐标）。
 * 相比旧版 31° 高俯角棋盘机位，压低至约 15° 戏剧性斜俯视（八方旅人式箱庭视角），
 * 让背景巨柱、破损拱门、黄昏天际与前景遮挡都能立起来，突出立体空间纵深。
 * 投影公式纯数学（不依赖 three/DOM），保证 HUD 面板、飘字与 3D 角色严格对齐。
 */
import type { BattleState, Unit } from '../battle/types';

/** 画布逻辑分辨率（Steam标准16:9） */
export const VIEW_W = 1280;
export const VIEW_H = 720;

/** 战斗台面的世界范围（单位：米）。X 向右，Y 向上，-Z 远离相机 */
export const STAGE = {
  halfW: 5.4,
  farZ: -6.8,
  nearZ: 4.8,
} as const;

/** 低机位斜俯视（约 15.2°），偏长焦 30° FOV，呈现 HD-2D 微缩箱庭的空间压缩感 */
export const CAMERA = {
  fov: 30,
  pos: { x: 0, y: 5.2, z: 14.8 },
  look: { x: 0, y: 0.75, z: -1.6 },
} as const;

/** 角色立绘的世界高度（米）。屏幕像素高 = 世界高 × 该深度的 scale */
export const CHAR_H = 1.32;
export const BOSS_H = 2.75;

export interface World { x: number; y: number; z: number }
export interface Projected { x: number; y: number; scale: number }

type V3 = { x: number; y: number; z: number };
const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
/** 相机不滚转且位于中轴上 → 右向量恒为 +X，上向量 = right × dir */
const DIR = (() => {
  const d = sub(CAMERA.look, CAMERA.pos);
  const l = Math.hypot(d.x, d.y, d.z);
  return { x: d.x / l, y: d.y / l, z: d.z / l };
})();
const UP: V3 = { x: 0, y: -DIR.z, z: DIR.y };
const TAN_HALF = Math.tan((CAMERA.fov * Math.PI) / 360);
const ASPECT = VIEW_W / VIEW_H;

/** 世界坐标 → 逻辑像素。scale = 该深度的「像素/米」，用于把立绘高度换算成屏幕尺寸 */
export function projectPoint(p: V3): Projected {
  const v = sub(p, CAMERA.pos);
  const depth = dot(v, DIR);
  return {
    x: (1 + dot(v, { x: 1, y: 0, z: 0 }) / depth / (TAN_HALF * ASPECT)) * VIEW_W / 2,
    y: (1 - dot(v, UP) / depth / TAN_HALF) * VIEW_H / 2,
    scale: VIEW_H / 2 / (TAN_HALF * depth),
  };
}

/** u∈[0,1]横向，v∈[0,1]纵深(0=远) → 台面上的世界坐标 */
export function worldOf(u: number, v: number): World {
  return { x: (u - 0.5) * STAGE.halfW * 2, y: 0, z: STAGE.farZ + (STAGE.nearZ - STAGE.farZ) * v };
}

/** 逻辑台面坐标 → 屏幕像素 */
export function project(u: number, v: number): Projected {
  return projectPoint(worldOf(u, v));
}

/** 单位站位表（纵深错落，拉开前后空间感） */
const FRONT_UV: Record<number, { u: number; v: number }> = {
  0: { u: 0.68, v: 0.30 },
  1: { u: 0.76, v: 0.56 },
  2: { u: 0.84, v: 0.80 },
};
export const BOSS_UV = { u: 0.27, v: 0.55 };

/** 单位脚底的世界站位。后备：更靠后更靠右（半透明与缩小在渲染层处理） */
export function unitWorld(u: Unit): World {
  const base = FRONT_UV[u.cfg.slot];
  return u.front
    ? worldOf(base.u, base.v)
    : worldOf(Math.min(0.95, base.u + 0.10), Math.max(0, base.v - 0.12));
}

export function unitPos(u: Unit): Projected {
  return projectPoint(unitWorld(u));
}

export function bossWorld(): World {
  return worldOf(BOSS_UV.u, BOSS_UV.v);
}

export function bossPos(): Projected {
  return projectPoint(bossWorld());
}

export function posOf(s: BattleState, id: string): Projected {
  if (id === 'boss') return bossPos();
  const u = s.units.find(x => x.cfg.id === id);
  if (!u) throw new Error(`未知单位: ${id}`);
  return unitPos(u);
}
