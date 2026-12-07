/**
 * 特性的战斗端解释：把 TraitDef 映射到既有伤害与ATB管道。
 * 只读 cfg.traits，不修改战斗状态结构。
 */
import { TRAITS, type TraitDef } from '../../config/traits';
import type { BattleState, CharacterConfig } from './types';

export function traitsOf(cfg: CharacterConfig): TraitDef[] {
  const out: TraitDef[] = [];
  for (const id of cfg.traits ?? []) {
    const t = TRAITS[id];
    if (t) out.push(t);
  }
  return out;
}

/** 某单位某特性字段的合计值（多个特性同字段相加） */
export function traitSum(cfg: CharacterConfig, key: keyof TraitDef): number {
  let sum = 0;
  for (const t of traitsOf(cfg)) {
    const v = t[key];
    if (typeof v === 'number') sum += v;
  }
  return sum;
}

/** 战术指挥光环：任一存活单位携带 teamSpdPerAlive 时，全队速度倍率（上限+15%） */
export function teamSpeedMul(s: BattleState): number {
  let perAlive = 0;
  for (const u of s.units) {
    if (!u.alive) continue;
    perAlive = Math.max(perAlive, traitSum(u.cfg, 'teamSpdPerAlive'));
  }
  if (perAlive <= 0) return 1;
  const alive = s.units.filter(u => u.alive).length;
  return 1 + Math.min(0.15, perAlive * alive);
}
