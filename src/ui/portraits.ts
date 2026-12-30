/**
 * 像素头像裁剪缓存 + 古典 RPG 矢量纹章图标库（零外部图标依赖，兼容单文件打包）。
 * 启动时一次性将精灵表裁出清晰的像素头像 dataURL，供战斗行动轴、全队状态、编队、图鉴、抽卡复用。
 */
import { CHAR_ANIMS, CHAR_FRAME, BOSS_ANIMS, BOSS_FRAME, type Assets } from './sprites';
import { ENEMIES } from '../../config/enemies';

export interface PortraitCache {
  /** 精绘方头像（160×160，用于行动轴、全队血条、地图与结算；缺失时回退像素头像） */
  chars: Record<string, string>;
  /** 精绘半身立绘（3:4 高清原图，用于英雄档案、图鉴卡、抽卡、编队水印与爆发 Cut-in） */
  busts: Record<string, string>;
  /** 是否拥有高清精绘立绘（决定渲染时走平滑缩放还是像素锐化） */
  hasArt: Record<string, boolean>;
  boss: string;
  /** 敌种/Boss 精绘方头像（160×160，用于 Boss 血条与行动轴；缺失时回退色相像素头像） */
  enemies: Record<string, string>;
  /** 敌种/Boss 高清原图（用于敌种图鉴卡、地图敌情透视徽章与强敌登场 Cut-in） */
  enemyBusts: Record<string, string>;
  /** 敌种是否拥有高清精绘立绘 */
  hasEnemyArt: Record<string, boolean>;
}

function cropSprite(
  img: HTMLImageElement,
  sx: number, sy: number, sw: number, sh: number,
  outSize: number,
  hueDeg = 0,
): string {
  const c = document.createElement('canvas');
  c.width = outSize;
  c.height = outSize;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  if (hueDeg) ctx.filter = `hue-rotate(${hueDeg}deg) saturate(1.15)`;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outSize, outSize);
  return c.toDataURL('image/png');
}

/** 从 3:4 精绘立绘上中部聚焦面部裁出 160×160 高清方头像 */
function cropPaintedFace(img: HTMLImageElement, outSize = 160): string {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const side = Math.round(Math.min(w * 0.84, h * 0.63));
  const sx = Math.round((w - side) / 2);
  const sy = Math.round(h * 0.02);
  const c = document.createElement('canvas');
  c.width = outSize;
  c.height = outSize;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, side, side, 0, 0, outSize, outSize);
  return c.toDataURL('image/jpeg', 0.9);
}

/** 从 1:1 敌种精绘立绘中上部裁出 160×160 高清方头像 */
function cropPaintedEnemy(img: HTMLImageElement, outSize = 160): string {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const side = Math.round(Math.min(w, h) * 0.86);
  const sx = Math.round((w - side) / 2);
  const sy = Math.round((h - side) * 0.25);
  const c = document.createElement('canvas');
  c.width = outSize;
  c.height = outSize;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, side, side, 0, 0, outSize, outSize);
  return c.toDataURL('image/jpeg', 0.9);
}

/** 启动加载贴图后构建一次头像与半身立绘缓存 */
export function buildPortraitCache(assets: Assets): PortraitCache {
  const chars: Record<string, string> = {};
  const busts: Record<string, string> = {};
  const hasArt: Record<string, boolean> = {};
  for (const [id, img] of Object.entries(assets.chars)) {
    const painted = assets.portraits[id];
    if (painted) {
      chars[id] = cropPaintedFace(painted, 160);
      busts[id] = painted.src;
      hasArt[id] = true;
    } else {
      const px = cropSprite(img, 0, CHAR_ANIMS.idle.row * CHAR_FRAME, CHAR_FRAME, CHAR_FRAME, 128);
      chars[id] = px;
      busts[id] = px;
      hasArt[id] = false;
    }
  }
  const boss = cropSprite(assets.boss, 0, BOSS_ANIMS.idle.row * BOSS_FRAME, BOSS_FRAME, BOSS_FRAME, 128);
  const enemies: Record<string, string> = {};
  const enemyBusts: Record<string, string> = {};
  const hasEnemyArt: Record<string, boolean> = {};
  for (const [id, cfg] of Object.entries(ENEMIES)) {
    const painted = assets.enemyPortraits?.[id];
    if (painted) {
      enemies[id] = cropPaintedEnemy(painted, 160);
      enemyBusts[id] = painted.src;
      hasEnemyArt[id] = true;
    } else {
      const px = cropSprite(assets.boss, 0, BOSS_ANIMS.idle.row * BOSS_FRAME, BOSS_FRAME, BOSS_FRAME, 128, cfg.hue ?? 0);
      enemies[id] = px;
      enemyBusts[id] = px;
      hasEnemyArt[id] = false;
    }
  }
  return { chars, busts, hasArt, boss, enemies, enemyBusts, hasEnemyArt };
}

/** 古典细线矢量纹章图标（统一 24×24 viewBox，随 currentColor 着色） */
export const ICONS = {
  sword: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19.5 4.5 13 11m6.5-6.5-5 1-5.5 5.5m10.5-6.5-1 5-5.5 5.5M6 14l4 4m-5.5 1.5L8 16"/></svg>`,
  swords: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19 19 5M15 5h4v4M5 15l4 4M19 19 5 5M9 5H5v4M19 15l-4 4"/></svg>`,
  magic: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.1 5.9L20 11l-5.9 2.1L12 19l-2.1-5.9L4 11l5.9-2.1L12 3z"/><circle cx="18.5" cy="5.5" r="1.2" fill="currentColor" stroke="none"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6l-7-3z"/><path d="M12 7v9"/></svg>`,
  heal: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/><circle cx="12" cy="12" r="8.5" stroke-opacity="0.45"/></svg>`,
  swap: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8h11l-3-3M17 16H6l3 3"/></svg>`,
  tower: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 21h10M8 21V9l4-5 4 5v12M10 13h4M10 17h4M12 4V2"/></svg>`,
  party: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="7.5" r="3"/><path d="M6.5 19.5c.6-3.2 2.7-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="5.5" cy="10" r="2"/><circle cx="18.5" cy="10" r="2"/></svg>`,
  book: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17.5H6.5A2.5 2.5 0 0 0 4 21V5.5zM20 5.5A2.5 2.5 0 0 0 17.5 3H12v17.5h5.5A2.5 2.5 0 0 1 20 21V5.5z"/></svg>`,
  star: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5 14.8 9l6.7.6-5.1 4.4 1.6 6.5L12 17l-6 3.5 1.6-6.5L2.5 9.6 9.2 9 12 2.5z"/></svg>`,
  skull: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a7 7 0 0 0-7 7c0 2.5 1.3 4.3 3 5.3V19h8v-3.7c1.7-1 3-2.8 3-5.3a7 7 0 0 0-7-7z"/><circle cx="9.5" cy="10.5" r="1.3" fill="currentColor"/><circle cx="14.5" cy="10.5" r="1.3" fill="currentColor"/><path d="M10 19v-2.5M14 19v-2.5"/></svg>`,
  campfire: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c2.8 3.2 4.5 5.4 4.5 8.2a4.5 4.5 0 1 1-9 0C7.5 8.4 9.2 6.2 12 3z"/><path d="M5 19.5 19 16M5 16l14 3.5"/></svg>`,
  chest: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="16" height="9" rx="1"/><path d="M4 10c0-3.2 3.2-5 8-5s8 1.8 8 5M10.5 10v4h3v-4"/></svg>`,
  shop: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6.5 9.5 3h5L16 6.5M6 12c0-3.2 2.4-5.5 6-5.5s6 2.3 6 5.5c0 4.5-2.2 8-6 8s-6-3.5-6-8z"/><circle cx="12" cy="13" r="2.2"/></svg>`,
  crown: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 17 5 7l4.5 4L12 5l2.5 6L19 7l1.5 10h-17zM4 20h16"/></svg>`,
  potion: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 3h5M10.5 3v4.2L6 13.8A4.2 4.2 0 0 0 9.5 20h5a4.2 4.2 0 0 0 3.5-6.2l-4.5-6.6V3"/><path d="M7.5 14h9" stroke-opacity="0.7"/></svg>`,
  incense: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 13h12l-1.5 6h-9L6 13zM9 13c0-2 1.5-2.5 1.5-4.5S9 6 10.5 4M14 13c0-2 1.5-2.5 1.5-4.5S14 6 15.5 4M8 20.5h8"/></svg>`,
  whetstone: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15.5 15.5 4l4.5 4.5L8.5 20 4 15.5z"/><path d="M12.5 7 17 11.5M5 5l2 2"/></svg>`,
  relic: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 19 10l-7 11L5 10l7-7z"/><path d="M5 10h14M12 3v18" stroke-opacity="0.45"/></svg>`,
  coin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M12 7.5v9M9.5 10.5 12 8l2.5 2.5" stroke-linecap="round"/></svg>`,
} as const;

export function itemIcon(itemId: string): string {
  if (itemId === 'potion') return ICONS.potion;
  if (itemId === 'incense') return ICONS.incense;
  if (itemId === 'whetstone') return ICONS.whetstone;
  return ICONS.relic;
}

export function skillIcon(kind: string): string {
  if (kind === 'magic') return ICONS.magic;
  if (kind === 'heal') return ICONS.heal;
  if (kind === 'buff') return ICONS.shield;
  return ICONS.sword;
}

export function nodeIcon(kind: string): string {
  switch (kind) {
    case 'fight': return ICONS.swords;
    case 'elite': return ICONS.skull;
    case 'rest': return ICONS.campfire;
    case 'treasure': return ICONS.chest;
    case 'shop': return ICONS.shop;
    case 'event': return ICONS.magic;
    case 'boss': return ICONS.crown;
    default: return ICONS.swords;
  }
}
