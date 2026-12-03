/**
 * 英雄招募（抽卡）。卡池=现有6名英雄，重复获得转化为星辉提升星级；
 * 满星后溢出返还星尘。纯逻辑，rng可注入便于单测。
 */
import { PARTY } from '../../config/battle';
import { STAR_MAX, type MetaSave } from './save';

export const GACHA = {
  singleCost: 30,
  tenCost: 270,      // 十连9折
  overflowDust: 10,  // 满星重复返还
} as const;

export interface PullResult {
  heroId: string;
  name: string;
  cls: string;
  color: string;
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
  const results: PullResult[] = [];
  for (let i = 0; i < n; i++) {
    const heroId = ids[Math.floor(rng() * ids.length)];
    const hero = PARTY[heroId];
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
      heroId, name: hero.name, cls: hero.cls, color: hero.color,
      starBefore: before, starAfter: after, overflow,
    });
  }
  return results;
}
