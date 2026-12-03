/**
 * 精灵表加载与动画帧规格。
 * 素材：RPG Pixel Pack（CC0，见public/assets/LICENSE-CC0.txt）。
 * 角色表192×576=6列×18行，每帧32×32；Boss表320×320=5列×5行，每帧64×64。
 */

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
  boss: HTMLImageElement;
  dungeon: HTMLImageElement;
}

const CHAR_IDS = ['swordsman', 'fighter', 'lancer', 'guard', 'healer', 'mage'];

/** 单文件构建时由 HTML 注入：原始路径 -> dataURL（见 scripts/build-single.mjs） */
const ASSET_MAP: Record<string, string> | undefined =
  (globalThis as { __ASSETS__?: Record<string, string> }).__ASSETS__;

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`素材加载失败: ${src}`));
    img.src = ASSET_MAP?.[src] ?? src;
  });
}

/** 启动时一次性加载全部素材；失败会抛错由入口显示 */
export async function loadAssets(): Promise<Assets> {
  const chars: Record<string, HTMLImageElement> = {};
  await Promise.all(CHAR_IDS.map(async id => {
    chars[id] = await load(`/assets/chars/${id}.png`);
  }));
  const [boss, dungeon] = await Promise.all([
    load('/assets/boss/golem.png'),
    load('/assets/env/dungeon.png'),
  ]);
  return { chars, boss, dungeon };
}

/** 某个动画在给定时间内应显示的帧号；非循环动画停在最后一帧 */
export function frameAt(spec: AnimSpec, elapsedSec: number): number {
  const f = Math.floor(elapsedSec * spec.fps);
  return spec.loop ? f % spec.frames : Math.min(f, spec.frames - 1);
}