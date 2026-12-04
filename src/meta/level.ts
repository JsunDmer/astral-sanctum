/**
 * 英雄等级与成长（设计文档4.2成长率的最小版）。
 * 升级时六维按职业成长星独立判定（20%~80%），成功则增加基础值的约2%（速度1%，至少+1）。
 * 成长结果写入存档（MetaSave.levels），战斗中由 leveledHero 叠加到基础配置。
 */
import { PARTY } from '../../config/battle';
import { CLASSES } from '../../config/classes';
import type { CharacterConfig } from '../battle/types';

export const LEVEL_CAP = 20;

export interface StatGain { hp: number; atk: number; mag: number; def: number; res: number; spd: number }
export interface HeroLevel { lv: number; xp: number; gain: StatGain }
export type LevelMap = Record<string, HeroLevel>;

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

/** 职业成长星（力/魔/速/体/防/魔防） */
function growthStars(heroId: string): number[] {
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

/** 给单个英雄加经验并结算升级，返回提升的等级数（0=未升级） */
export function addXp(map: LevelMap, id: string, xp: number, rng: () => number = Math.random): number {
  const base = PARTY[id];
  if (!base || xp <= 0) return 0;
  const cur = heroLevel(map, id);
  const st: HeroLevel = { lv: cur.lv, xp: cur.xp, gain: { ...cur.gain } };
  const stars = growthStars(id);
  st.xp += xp;
  let ups = 0;
  while (st.lv < LEVEL_CAP && st.xp >= xpToNext(st.lv)) {
    st.xp -= xpToNext(st.lv);
    st.lv += 1;
    const g = rollGain(base, stars, rng);
    for (const k of GAIN_KEYS) st.gain[k] += g[k];
    ups += 1;
  }
  if (st.lv >= LEVEL_CAP) st.xp = 0; // 满级不滚存经验
  map[id] = st;
  return ups;
}

/** 基础配置 + 等级成长 → 战斗/展示用配置（不修改全局PARTY） */
export function leveledHero(id: string, map: LevelMap): CharacterConfig {
  const base = PARTY[id];
  const st = map[id];
  if (!base || !st) return base;
  return {
    ...base,
    hp: base.hp + st.gain.hp,
    atk: base.atk + st.gain.atk,
    mag: base.mag + st.gain.mag,
    def: base.def + st.gain.def,
    res: base.res + st.gain.res,
    spd: base.spd + st.gain.spd,
  };
}
