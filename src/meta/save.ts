/**
 * 局外存档（localStorage）：星尘、英雄星级、图鉴、编队。
 * 纯逻辑 + 可注入存储，便于Node环境单测；浏览器隐私模式下静默降级为内存档。
 */
import { PARTY } from '../../config/battle';
import type { CharacterConfig } from '../battle/types';
import type { RunState } from '../run/run';
import { addXp, leveledHero, levelCapOf, xpToNext, type ClassMap, type LevelMap } from './level';

export interface MetaSave {
  version: 1;
  dust: number;                 // 星尘（抽卡货币）
  bestFloor: number;            // 历史最佳层
  clears: number;               // 登顶次数
  runs: number;                 // 挑战次数
  pulls: number;                // 累计招募次数
  stars: Record<string, number>; // 英雄id -> 星级 1..5
  levels: LevelMap;             // 英雄id -> 等级/经验/成长
  classes: ClassMap;            // 英雄id -> 转职分支id（未转职无键）
  relicsSeen: string[];
  enemiesSeen: string[];
  partyOrder: string[];         // 前3=前卫，后3=后备
}

export const SAVE_KEY = 'sizilian.meta.v1';
export const STAR_MAX = 5;
const INITIAL_DUST = 120;

/** 默认编队：沿用PARTY的键序（剑士/格斗/枪兵前卫，重装/治疗/法师后备） */
export function defaultOrder(): string[] {
  return Object.keys(PARTY);
}

export function defaultSave(): MetaSave {
  const stars: Record<string, number> = {};
  for (const id of defaultOrder()) stars[id] = 1;
  return {
    version: 1, dust: INITIAL_DUST, bestFloor: 0, clears: 0, runs: 0, pulls: 0,
    stars, levels: {}, classes: {}, relicsSeen: [], enemiesSeen: [], partyOrder: defaultOrder(),
  };
}

export interface KVStore {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function browserStore(): KVStore | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadSave(store: KVStore | null = browserStore()): MetaSave {
  const d = defaultSave();
  if (!store) return d;
  try {
    const raw = store.getItem(SAVE_KEY);
    if (!raw) return d;
    const p = JSON.parse(raw) as Partial<MetaSave>;
    const merged: MetaSave = { ...d, ...p, stars: { ...d.stars, ...(p.stars ?? {}) } };
    merged.partyOrder = sanitizeOrder(merged.partyOrder);
    return merged;
  } catch {
    return d;
  }
}

export function writeSave(save: MetaSave, store: KVStore | null = browserStore()): void {
  try {
    store?.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // 隐私模式/配额满：本轮仍可玩，只是不落盘
  }
}

export function resetSave(store: KVStore | null = browserStore()): MetaSave {
  try {
    store?.removeItem(SAVE_KEY);
  } catch {
    // 忽略
  }
  return defaultSave();
}

/** 编队合法性：去重、保序、补齐缺失英雄，固定6人 */
function sanitizeOrder(order: string[] | undefined): string[] {
  const ids = defaultOrder();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of order ?? []) {
    if (ids.includes(id) && !seen.has(id)) { out.push(id); seen.add(id); }
  }
  for (const id of ids) if (!out.includes(id)) out.push(id);
  return out.slice(0, 6);
}

/** 编队顺序 → 战斗用party（前3人=前卫slot0-2，后3人=后备slot0-2），携带等级成长与转职 */
export function partyFromOrder(order: string[], levels: LevelMap = {}, classes: ClassMap = {}): Record<string, CharacterConfig> {
  const out: Record<string, CharacterConfig> = {};
  sanitizeOrder(order).forEach((id, i) => {
    const base = PARTY[id];
    if (!base) return;
    const leveled = leveledHero(id, levels, classes[id]);
    out[id] = { ...leveled, slot: (i % 3) as 0 | 1 | 2, front: i < 3 };
  });
  return out;
}

/** 星级加成：每多1星，全队HP+1.5%、攻/魔+1%（挂进BattleMods管道） */
export function starBonusMods(save: MetaSave): { hpPct: number; atkPct: number } {
  let extra = 0;
  for (const v of Object.values(save.stars)) extra += Math.max(0, Math.min(STAR_MAX, v) - 1);
  return { hpPct: extra * 0.015, atkPct: extra * 0.01 };
}

/** 本轮星尘收益：普通战斗+2、精英/决战+3、登顶+20 */
export function runPayout(run: RunState): number {
  return run.stats.fights * 2 + run.stats.eliteWins * 3 + (run.phase === 'won' ? 20 : 0);
}

export interface RunSummary {
  dustGained: number;
  newBest: boolean;
  won: boolean;
  xpGained: number;       // 本轮战斗累计经验（每名英雄各得一份）
  levelsGained: number;   // 全队合计升级次数
}

/** Run结束入档：星尘、最佳层、登顶数、遗物图鉴、英雄经验 */
export function finishRun(save: MetaSave, run: RunState, rng: () => number = Math.random): RunSummary {
  const dustGained = runPayout(run);
  const won = run.phase === 'won';
  save.dust += dustGained;
  const newBest = run.floor > save.bestFloor;
  save.bestFloor = Math.max(save.bestFloor, run.floor);
  if (won) save.clears += 1;
  for (const id of run.relics) {
    if (!save.relicsSeen.includes(id)) save.relicsSeen.push(id);
  }
  const xpGained = run.xp;
  let levelsGained = 0;
  for (const id of Object.keys(run.party)) {
    levelsGained += addXp(save.levels, id, xpGained, rng, save.classes[id]);
  }
  return { dustGained, newBest, won, xpGained, levelsGained };
}

/** 英雄当前等级/经验展示数据（到当前上限时need=0） */
export function heroProgress(save: MetaSave, id: string): { lv: number; xp: number; need: number; cap: number } {
  const st = save.levels[id];
  const lv = st?.lv ?? 1;
  const cap = levelCapOf(save.classes, id);
  return { lv, xp: st?.xp ?? 0, need: lv >= cap ? 0 : xpToNext(lv), cap };
}
