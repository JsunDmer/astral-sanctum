/**
 * 遗物池（设计文档6.3.1最小版）：每个遗物对应 BattleMods 的一个加法字段，
 * 全部挂在既有数值管道上，不引入战斗外的复杂结算。
 */
import { NO_MODS, type BattleMods } from '../src/battle/types';

export interface RelicDef {
  id: string;
  name: string;
  desc: string;
  apply: Partial<BattleMods>;
}

export const RELICS: RelicDef[] = [
  { id: 'warCharm', name: '狂战护符', desc: '全队攻击与魔力 +10%', apply: { atkPct: 0.10 } },
  { id: 'stoneHeart', name: '石心护符', desc: '全队受到的伤害 -10%', apply: { dmgTakenPct: 0.10 } },
  { id: 'guardCloak', name: '守护披风', desc: '全队最大HP +15%', apply: { hpPct: 0.15 } },
  { id: 'swiftBoots', name: '疾风靴', desc: '全队速度 +8%', apply: { spdPct: 0.08 } },
  { id: 'breakSigil', name: '破阵纹章', desc: '破防期间Boss防御额外 -10%', apply: { breakDefDownExtra: 0.10 } },
  { id: 'starHammer', name: '碎星锤', desc: '破防值累积 +20%', apply: { breakPowerPct: 0.20 } },
  { id: 'chainCore', name: '连携核心', desc: '倒地/挑飞窗口 +4tick', apply: { windowExtra: 4 } },
  { id: 'impactRune', name: '冲击符文', desc: '落地追击倍率 +0.5', apply: { smashMulExtra: 0.5 } },
  { id: 'soulFang', name: '汲魂之牙', desc: '四连完成时全队回复10%HP', apply: { healOnSmashPct: 0.10 } },
  { id: 'warHorn', name: '进军号角', desc: '入场技威力 +30%', apply: { entryPowerPct: 0.30 } },
  { id: 'bloodCharm', name: '嗜血护符', desc: '四连完成时全队额外回复8%HP', apply: { healOnSmashPct: 0.08 } },
  { id: 'warBanner', name: '破军战旗', desc: '全队攻击 +6% · 破防值累积 +10%', apply: { atkPct: 0.06, breakPowerPct: 0.10 } },
  { id: 'ironSeal', name: '铁壁徽章', desc: '受伤 -6% · 最大HP +6%', apply: { dmgTakenPct: 0.06, hpPct: 0.06 } },
  { id: 'starPrism', name: '星辉棱镜', desc: '入场技 +20% · 落地追击倍率 +0.3', apply: { entryPowerPct: 0.20, smashMulExtra: 0.3 } },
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
