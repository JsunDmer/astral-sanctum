/**
 * 英雄招募（抽卡）。卡池=现有6名英雄，重复获得转化为星辉提升星级；
 * 满星后溢出返还星尘。按稀有度加权（N40/R40/SR15/SSR5，档内均分）。
 * 纯逻辑，rng可注入便于单测。
 */
import { PARTY } from '../../config/battle';
import type { Rarity } from '../battle/types';
import { RARITY_PULL_WEIGHT } from '../../config/traits';
import { STAR_MAX, type MetaSave } from './save';

export const GACHA = {
  singleCost: 30,
  tenCost: 270,      // 十连9折
  overflowDust: 10,  // 满星重复返还
  pityMax: 30,       // 30 抽保底必出 SSR
} as const;

export interface PullResult {
  heroId: string;
  name: string;
  cls: string;
  color: string;
  rarity: Rarity;
  starBefore: number;
  starAfter: number;
  overflow: boolean; // 满星溢出，返还星尘
}

export function pullCost(times: number): number {
  return times >= 10 ? GACHA.tenCost : GACHA.singleCost;
}

/**
 * 招募 times 次（1或10）。星尘不足返回null且不扣费；
 * 否则就地更新 save（dust/stars/pulls），返回每次的结果供动画展示。
 */
export function pullHeroes(save: MetaSave, times: number, rng: () => number = Math.random): PullResult[] | null {
  const n = times >= 10 ? 10 : 1;
  const cost = pullCost(n);
  if (save.dust < cost) return null;
  save.dust -= cost;
  const ids = Object.keys(PARTY);
  // 稀有度加权池：档位总权重在档内均分（累计权重表）
  const tierCount: Record<string, number> = {};
  for (const id of ids) tierCount[PARTY[id].rarity] = (tierCount[PARTY[id].rarity] ?? 0) + 1;
  const cumulative: number[] = [];
  let total = 0;
  for (const id of ids) {
    const rarity = PARTY[id].rarity;
    total += RARITY_PULL_WEIGHT[rarity] / tierCount[rarity];
    cumulative.push(total);
  }
  const pickHero = (r: number): string => {
    const roll = r * total;
    for (let k = 0; k < ids.length; k++) {
      if (roll < cumulative[k]) return ids[k];
    }
    return ids[ids.length - 1];
  };
  const ssrIds = ids.filter(id => PARTY[id].rarity === 'SSR');
  const srPlusIds = ids.filter(id => PARTY[id].rarity === 'SR' || PARTY[id].rarity === 'SSR');
  const results: PullResult[] = [];
  let hadSrPlus = false;
  for (let i = 0; i < n; i++) {
    const rVal = rng();
    const curPity = (save.pity ?? 0) + 1;
    let heroId: string;
    if (curPity >= GACHA.pityMax && ssrIds.length > 0) {
      heroId = ssrIds[Math.floor(rVal * ssrIds.length) % ssrIds.length];
    } else if (n >= 10 && i === n - 1 && !hadSrPlus && srPlusIds.length > 0) {
      // 十连保底：前 9 抽未出 SR/SSR，第 10 抽必定提升至 SR 以上
      heroId = srPlusIds[Math.floor(rVal * srPlusIds.length) % srPlusIds.length];
    } else {
      heroId = pickHero(rVal);
    }
    const hero = PARTY[heroId];
    if (hero.rarity === 'SSR') {
      save.pity = 0;
      hadSrPlus = true;
    } else {
      save.pity = curPity;
      if (hero.rarity === 'SR') hadSrPlus = true;
    }
    const before = save.stars[heroId] ?? 1;
    let after = before;
    let overflow = false;
    if (before >= STAR_MAX) {
      save.dust += GACHA.overflowDust;
      overflow = true;
    } else {
      after = before + 1;
      save.stars[heroId] = after;
    }
    save.pulls += 1;
    results.push({
      heroId, name: hero.name, cls: hero.cls, color: hero.color, rarity: hero.rarity,
      starBefore: before, starAfter: after, overflow,
    });
  }
  return results;
}
