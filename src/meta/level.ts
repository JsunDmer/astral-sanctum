/**
 * 英雄等级与转职成长（设计文档4.2成长率 + 3.4最上级职业的最小版）。
 * 升级时六维按职业成长星独立判定（20%~80%），成功则增加基础值的约2%（速度1%，至少+1）。
 * Lv20 可转职（二选一）：职业名/定位/技能组/基础属性重分配变化，上限提高到 Lv30，成长按新职业星。
 * 成长与转职结果写入存档，战斗中由 leveledHero 组合出最终配置。
 */
import { PARTY } from '../../config/battle';
import { CLASSES } from '../../config/classes';
import { transferById, transfersOf, type TransferDef } from '../../config/transfers';
import type { CharacterConfig } from '../battle/types';

export const LEVEL_CAP = 20;        // 转职前等级上限 = 转职解锁等级
export const LEVEL_CAP_POST = 30;   // 转职后等级上限
export const TRANSFER_LEVEL = 20;

export interface StatGain { hp: number; atk: number; mag: number; def: number; res: number; spd: number }
export interface HeroLevel { lv: number; xp: number; gain: StatGain }
export type LevelMap = Record<string, HeroLevel>;
export type ClassMap = Record<string, string>; // heroId -> 转职id

export const GAIN_KEYS: (keyof StatGain)[] = ['hp', 'atk', 'mag', 'def', 'res', 'spd'];

const NO_GAIN: StatGain = { hp: 0, atk: 0, mag: 0, def: 0, res: 0, spd: 0 };

/** 升到下一级所需经验（lv → lv+1）。节奏：一轮满通≈340经验，约5轮升到Lv6、10轮Lv10 */
export function xpToNext(lv: number): number {
  return 200 + 40 * (lv - 1);
}

/** 单场战斗经验：随层数增长，失败给 60% */
export function xpForBattle(floor: number, win: boolean): number {
  const base = 12 + 4 * Math.max(1, floor);
  return win ? base : Math.round(base * 0.6);
}

export function levelCapOf(classes: ClassMap, id: string): number {
  return classes[id] ? LEVEL_CAP_POST : LEVEL_CAP;
}

/** 英雄可选的转职分支（已转职或未解锁时为空） */
export function availableTransfers(map: LevelMap, classes: ClassMap, id: string): TransferDef[] {
  if (classes[id]) return [];
  const lv = map[id]?.lv ?? 1;
  return lv >= TRANSFER_LEVEL ? transfersOf(id) : [];
}

/** 当前成长星：转职后用分支成长表，否则用职业表（力/魔/速/体/防/魔防） */
function growthStars(heroId: string, classId?: string): number[] {
  if (classId) {
    const t = transferById(classId);
    if (t && t.heroId === heroId) return [...t.growth];
  }
  const cls = CLASSES.find(c => c.id === PARTY[heroId]?.cls);
  return cls ? [...cls.growth] : [3, 3, 3, 3, 3, 3];
}

export function heroLevel(map: LevelMap, id: string): HeroLevel {
  return map[id] ?? { lv: 1, xp: 0, gain: { ...NO_GAIN } };
}

/** 一次升级的成长判定；rng 调用顺序固定为 力→魔→速→体→防→魔防 */
function rollGain(base: CharacterConfig, stars: number[], rng: () => number): StatGain {
  const p = (star: number) => 0.2 + 0.15 * (star - 1);
  const inc = (v: number, pct: number) => Math.max(1, Math.round(v * pct));
  const g: StatGain = { ...NO_GAIN };
  if (rng() < p(stars[0])) g.atk = inc(base.atk, 0.02);
  if (rng() < p(stars[1])) g.mag = inc(base.mag, 0.02);
  if (rng() < p(stars[2])) g.spd = inc(base.spd, 0.01);
  if (rng() < p(stars[3])) g.hp = inc(base.hp, 0.02);
  if (rng() < p(stars[4])) g.def = inc(base.def, 0.02);
  if (rng() < p(stars[5])) g.res = inc(base.res, 0.02);
  return g;
}

/** 给单个英雄加经验并结算升级，返回提升的等级数（0=未升级）。转职后上限30 */
export function addXp(map: LevelMap, id: string, xp: number, rng: () => number = Math.random, classId?: string): number {
  const base = PARTY[id];
  if (!base || xp <= 0) return 0;
  const cur = heroLevel(map, id);
  const st: HeroLevel = { lv: cur.lv, xp: cur.xp, gain: { ...cur.gain } };
  const stars = growthStars(id, classId);
  const cap = classId ? LEVEL_CAP_POST : LEVEL_CAP;
  st.xp += xp;
  let ups = 0;
  while (st.lv < cap && st.xp >= xpToNext(st.lv)) {
    st.xp -= xpToNext(st.lv);
    st.lv += 1;
    const g = rollGain(base, stars, rng);
    for (const k of GAIN_KEYS) st.gain[k] += g[k];
    ups += 1;
  }
  if (st.lv >= cap) st.xp = 0; // 满级不滚存经验
  map[id] = st;
  return ups;
}

/** 转职属性重分配（在基础+成长的总值上按百分比修正） */
function applyMods(v: number, pct?: number): number {
  return pct ? Math.round(v * (1 + pct)) : v;
}

/** 基础配置 + 等级成长 + 转职 → 战斗/展示用配置（不修改全局PARTY） */
export function leveledHero(id: string, map: LevelMap, classId?: string): CharacterConfig {
  const base = PARTY[id];
  if (!base) return base;
  const st = map[id];
  const t = classId ? transferById(classId) : undefined;
  const transfer = t && t.heroId === id ? t : undefined;
  if (!st && !transfer) return base;
  const gain = st?.gain ?? NO_GAIN;
  const hp = base.hp + gain.hp;
  const atk = base.atk + gain.atk;
  const mag = base.mag + gain.mag;
  const def = base.def + gain.def;
  const res = base.res + gain.res;
  const spd = base.spd + gain.spd;
  const m = transfer?.mods ?? {};
  return {
    ...base,
    cls: transfer?.name ?? base.cls,
    role: transfer?.role ?? base.role,
    skills: transfer ? [...transfer.skills] : base.skills,
    hp: applyMods(hp, m.hpPct),
    atk: applyMods(atk, m.atkPct),
    mag: applyMods(mag, m.magPct),
    def: applyMods(def, m.defPct),
    res: applyMods(res, m.resPct),
    spd: applyMods(spd, m.spdPct),
  };
}
