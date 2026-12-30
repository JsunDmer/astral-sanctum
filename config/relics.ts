/**
 * 遗物池（设计文档6.3.1最小版）：每个遗物对应 BattleMods 的一个加法字段，
 * 全部挂在既有数值管道上，不引入战斗外的复杂结算。
 */
import { NO_MODS, type BattleMods } from '../src/battle/types';

export type RelicTier = 'common' | 'rare' | 'legend';

export interface RelicDef {
  id: string;
  name: string;
  desc: string;
  tier?: RelicTier;
  archetype?: string;
  apply: Partial<BattleMods>;
}

export const RELICS: RelicDef[] = [
  // 基础强化遗物（14 件经典）
  { id: 'warCharm', name: '狂战护符', desc: '全队攻击与魔力 +10%', tier: 'common', archetype: '强攻', apply: { atkPct: 0.10 } },
  { id: 'stoneHeart', name: '石心护符', desc: '全队受到的伤害 -10%', tier: 'common', archetype: '坚盾', apply: { dmgTakenPct: 0.10 } },
  { id: 'guardCloak', name: '守护披风', desc: '全队最大HP +15%', tier: 'common', archetype: '坚盾', apply: { hpPct: 0.15 } },
  { id: 'swiftBoots', name: '疾风靴', desc: '全队速度 +8%', tier: 'common', archetype: '迅捷', apply: { spdPct: 0.08 } },
  { id: 'breakSigil', name: '破阵纹章', desc: '破防期间Boss防御额外 -10%', tier: 'common', archetype: '四连', apply: { breakDefDownExtra: 0.10 } },
  { id: 'starHammer', name: '碎星锤', desc: '破防值累积 +20%', tier: 'common', archetype: '四连', apply: { breakPowerPct: 0.20 } },
  { id: 'chainCore', name: '连携核心', desc: '倒地/挑飞窗口 +4tick', tier: 'rare', archetype: '四连', apply: { windowExtra: 4 } },
  { id: 'impactRune', name: '冲击符文', desc: '落地追击倍率 +0.5', tier: 'rare', archetype: '四连', apply: { smashMulExtra: 0.5 } },
  { id: 'soulFang', name: '汲魂之牙', desc: '四连完成时全队回复10%HP', tier: 'rare', archetype: '续航', apply: { healOnSmashPct: 0.10 } },
  { id: 'warHorn', name: '进军号角', desc: '入场技威力 +30%', tier: 'common', archetype: '接力', apply: { entryPowerPct: 0.30 } },
  { id: 'bloodCharm', name: '嗜血护符', desc: '四连完成时全队额外回复8%HP', tier: 'common', archetype: '续航', apply: { healOnSmashPct: 0.08 } },
  { id: 'warBanner', name: '破军战旗', desc: '全队攻击 +6% · 破防值累积 +10%', tier: 'common', archetype: '强攻', apply: { atkPct: 0.06, breakPowerPct: 0.10 } },
  { id: 'ironSeal', name: '铁壁徽章', desc: '受伤 -6% · 最大HP +6%', tier: 'common', archetype: '坚盾', apply: { dmgTakenPct: 0.06, hpPct: 0.06 } },
  { id: 'starPrism', name: '星辉棱镜', desc: '入场技 +20% · 落地追击倍率 +0.3', tier: 'rare', archetype: '接力', apply: { entryPowerPct: 0.20, smashMulExtra: 0.3 } },

  // 质变流派遗物（12 件高光构筑核心）
  { id: 'shadowRelay', name: '暗影接力披风', desc: '切人冷却 -14t · 入场技威力 +25%（高频接力流核心）', tier: 'legend', archetype: '接力流', apply: { switchCdReduce: 14, entryPowerPct: 0.25 } },
  { id: 'twinHourglass', name: '双子沙漏', desc: '切人冷却 -8t · 全队速度 +6%', tier: 'rare', archetype: '接力流', apply: { switchCdReduce: 8, spdPct: 0.06 } },
  { id: 'frostSmash', name: '冰霜追击印', desc: '四连完成额外击退Boss行动槽 +220 并延长力竭 +12t', tier: 'legend', archetype: '控场流', apply: { smashKnockExtra: 220, windowExtra: 2 } },
  { id: 'astralResonance', name: '星辉共鸣环', desc: '发动「星辉连携」时，行动者全部技能冷却立减 18t', tier: 'legend', archetype: '星辉流', apply: { burstCdReset: 18 } },
  { id: 'celestialWatch', name: '星穹怀表', desc: '每场战斗开局自带 +1 点星辉连携点 · 全队速度 +5%', tier: 'legend', archetype: '星辉流', apply: { startComboPoints: 1, spdPct: 0.05 } },
  { id: 'bloodChalice', name: '献祭圣杯', desc: '连携窗口期间全队伤害 +35%（破防/倒地/挑飞核爆）', tier: 'legend', archetype: '核爆流', apply: { comboDmgPct: 0.35 } },
  { id: 'shatterSeal', name: '碎裂圣印', desc: '连携窗口伤害 +18% · 破防减防额外 -8%', tier: 'rare', archetype: '核爆流', apply: { comboDmgPct: 0.18, breakDefDownExtra: 0.08 } },
  { id: 'arcaneCodex', name: '奥术圣典', desc: '全队魔法伤害 +28% · 破防累积 +15%（克制灵体核心）', tier: 'legend', archetype: '奥术流', apply: { magicDmgPct: 0.28, breakPowerPct: 0.15 } },
  { id: 'aetherLens', name: '以太聚焦镜', desc: '魔法伤害 +16% · 开局自带 +1 连携点', tier: 'rare', archetype: '奥术流', apply: { magicDmgPct: 0.16, startComboPoints: 1 } },
  { id: 'titanVow', name: '泰坦誓约盾', desc: '最大HP +25% · 受伤 -8% · 连携窗口 +2t', tier: 'rare', archetype: '坚盾', apply: { hpPct: 0.25, dmgTakenPct: 0.08, windowExtra: 2 } },
  { id: 'apexCrown', name: '星冠碎片', desc: '全队攻魔 +12% · 落地追击倍率 +0.6 · 速度 +6%', tier: 'legend', archetype: '核爆流', apply: { atkPct: 0.12, smashMulExtra: 0.6, spdPct: 0.06 } },
  { id: 'phoenixEmber', name: '不死鸟余烬', desc: '四连完成全队回复 +15% HP · 发动星辉连携减冷 10t', tier: 'rare', archetype: '续航', apply: { healOnSmashPct: 0.15, burstCdReset: 10 } },
];

/** 已拥有遗物 → 战斗修正（同字段加法叠加） */
export function modsOf(relicIds: string[]): BattleMods {
  const mods: BattleMods = { ...NO_MODS };
  const acc = mods as unknown as Record<string, number>;
  for (const id of relicIds) {
    const relic = RELICS.find(r => r.id === id);
    if (!relic) continue;
    for (const [k, v] of Object.entries(relic.apply)) acc[k] += v as number;
  }
  return mods;
}

/** 层间奖励：从未拥有的遗物中随机抽 count 张（精英战4选1，不足时返回剩余） */
export function rollRewards(owned: string[], rng: () => number = Math.random, count = 3): RelicDef[] {
  const pool = RELICS.filter(r => !owned.includes(r.id));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}
