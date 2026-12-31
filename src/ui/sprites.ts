/**
 * 精灵表加载与动画帧规格。
 * 素材：RPG Pixel Pack（CC0，见public/assets/LICENSE-CC0.txt）。
 * 角色表192×576=6列×18行，每帧32×32；Boss表320×320=5列×5行，每帧64×64。
 */

import { ENEMIES } from '../../config/enemies';

export interface AnimSpec { row: number; frames: number; fps: number; loop: boolean }

/** 角色动画行号来自素材包characters.json（side朝右，面向Boss） */
export const CHAR_ANIMS: Record<string, AnimSpec> = {
  idle:   { row: 2,  frames: 4, fps: 6,  loop: true },
  attack: { row: 11, frames: 4, fps: 12, loop: false },
  hurt:   { row: 14, frames: 2, fps: 8,  loop: false },
  death:  { row: 17, frames: 5, fps: 8,  loop: false },
};

/** Boss（creature布局）：单一朝向朝右，绘制时水平翻转让它面向左侧队伍 */
export const BOSS_ANIMS: Record<string, AnimSpec> = {
  idle:   { row: 0, frames: 4, fps: 6,  loop: true },
  attack: { row: 2, frames: 4, fps: 10, loop: false },
  hurt:   { row: 3, frames: 2, fps: 8,  loop: false },
  death:  { row: 4, frames: 5, fps: 8,  loop: false },
};

export const CHAR_FRAME = 32;
export const BOSS_FRAME = 64;

export interface Assets {
  chars: Record<string, HTMLImageElement>;
  portraits: Record<string, HTMLImageElement>;
  enemyPortraits: Record<string, HTMLImageElement>;
  enemySprites: Record<string, HTMLImageElement>;
  boss: HTMLImageElement;
  dungeon: HTMLImageElement;
}

const CHAR_IDS = ['swordsman', 'fighter', 'lancer', 'guard', 'healer', 'mage'];
const ENEMY_IDS = Object.keys(ENEMIES);

/** 单文件构建时由 HTML 注入：原始路径 -> dataURL（见 scripts/build-single.mjs） */
const ASSET_MAP: Record<string, string> | undefined =
  (globalThis as { __ASSETS__?: Record<string, string> }).__ASSETS__;

export function assetUrl(src: string): string {
  return ASSET_MAP?.[src] ?? src;
}

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`素材加载失败: ${src}`));
    img.src = assetUrl(src);
  });
}

function loadOptional(src: string): Promise<HTMLImageElement | null> {
  return load(src).catch(() => null);
}

/** 启动时一次性加载全部素材；精绘立绘缺失时优雅回退至像素精灵 */
export async function loadAssets(): Promise<Assets> {
  const chars: Record<string, HTMLImageElement> = {};
  const portraits: Record<string, HTMLImageElement> = {};
  const enemyPortraits: Record<string, HTMLImageElement> = {};
  const enemySprites: Record<string, HTMLImageElement> = {};
  await Promise.all([
    ...CHAR_IDS.map(async id => {
      const [spr, art] = await Promise.all([
        load(`/assets/chars/${id}.png`),
        loadOptional(`/assets/portraits/${id}.jpg`),
      ]);
      chars[id] = spr;
      if (art) portraits[id] = art;
    }),
    ...ENEMY_IDS.map(async id => {
      const [art, spr] = await Promise.all([
        loadOptional(`/assets/portraits/enemies/${id}.jpg`),
        loadOptional(`/assets/boss/enemies/${id}.png`),
      ]);
      if (art) enemyPortraits[id] = art;
      if (spr) enemySprites[id] = spr;
    }),
  ]);
  const [boss, dungeon] = await Promise.all([
    load('/assets/boss/golem.png'),
    load('/assets/env/dungeon.png'),
  ]);
  return { chars, portraits, enemyPortraits, enemySprites, boss, dungeon };
}

/** 某个动画在给定时间内应显示的帧号；非循环动画停在最后一帧 */
export function frameAt(spec: AnimSpec, elapsedSec: number): number {
  const f = Math.floor(elapsedSec * spec.fps);
  return spec.loop ? f % spec.frames : Math.min(f, spec.frames - 1);
}