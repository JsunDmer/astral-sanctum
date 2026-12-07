/**
 * 特性系统（设计文档4.3的最小版）：被动数值/触发能力，全部挂在既有伤害与ATB管道上。
 * 档位对应稀有度：N=普通特性、R=稀有特性、SR=1-2个、SSR=2个（至少1个传说）。
 */
import type { Rarity } from '../src/battle/types';

export type TraitTier = 'normal' | 'rare' | 'legend';

export const TRAIT_TIER_NAMES: Record<TraitTier, string> = {
  normal: '普通', rare: '稀有', legend: '传说',
};
export const TRAIT_TIER_COLORS: Record<TraitTier, string> = {
  normal: '#8a8f9c', rare: '#3fd8c2', legend: '#e8b34b',
};

export interface TraitDef {
  id: string;
  name: string;
  tier: TraitTier;
  desc: string;
  // 攻击侧（作用于该单位对Boss的伤害）
  physDefPierce?: number;   // 物理攻击无视目标防御百分比
  magicDmgPct?: number;     // 魔法伤害加成
  bonusVsSlower?: number;   // 对速度低于自己的敌人增伤
  bonusVsLowHp?: number;    // 对HP<30%的敌人增伤
  lifeStealPct?: number;    // 造成伤害的百分比回复自身HP
  // 防御侧（该单位作为受击目标时）
  dmgTakenPct?: number;     // 受到伤害减免（与遗物减免相加）
  lowHpDefBoost?: number;   // HP<30%时防御/魔防提升
  // 队伍光环
  teamSpdPerAlive?: number; // 每存活友军全队速度加成（上限15%）
}

export const TRAITS: Record<string, TraitDef> = {
  armorPierce: {
    id: 'armorPierce', name: '破甲专精', tier: 'normal',
    desc: '物理攻击无视目标15%防御',
    physDefPierce: 0.15,
  },
  tactician: {
    id: 'tactician', name: '战术指挥', tier: 'legend',
    desc: '我方每有1名存活单位，全队速度+3%（上限+15%）',
    teamSpdPerAlive: 0.03,
  },
  backstab: {
    id: 'backstab', name: '背刺大师', tier: 'rare',
    desc: '攻击速度低于自己的敌人时伤害+30%',
    bonusVsSlower: 0.3,
  },
  weakness: {
    id: 'weakness', name: '弱点洞察', tier: 'rare',
    desc: '攻击HP<30%的敌人时伤害+40%',
    bonusVsLowHp: 0.4,
  },
  ironWall: {
    id: 'ironWall', name: '铁壁', tier: 'normal',
    desc: '受到伤害 -10%（最终减伤）',
    dmgTakenPct: 0.1,
  },
  lifeDrain: {
    id: 'lifeDrain', name: '生命汲取', tier: 'rare',
    desc: '造成伤害时回复伤害量10%的HP',
    lifeStealPct: 0.1,
  },
  elementalMastery: {
    id: 'elementalMastery', name: '元素精通', tier: 'normal',
    desc: '魔法伤害 +20%',
    magicDmgPct: 0.2,
  },
  lastStand: {
    id: 'lastStand', name: '破釜沉舟', tier: 'rare',
    desc: 'HP<30%时防御/魔防 +50%',
    lowHpDefBoost: 0.5,
  },
};

/** 稀有度规则的特性数量约束（校验用） */
export function traitCountRule(rarity: Rarity): { min: number; max: number; needLegend: boolean } {
  switch (rarity) {
    case 'SSR': return { min: 2, max: 2, needLegend: true };
    case 'SR': return { min: 1, max: 2, needLegend: false };
    default: return { min: 1, max: 1, needLegend: false };
  }
}

/** 抽卡权重：稀有度档位总权重（档内均分），数值贴合设计文档4.4的稀有度分布 */
export const RARITY_PULL_WEIGHT: Record<Rarity, number> = {
  N: 40, R: 40, SR: 15, SSR: 5,
};
