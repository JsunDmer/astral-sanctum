/**
 * 转职树（设计文档第三章最上级职业的最小版）：每名英雄 Lv20 二选一。
 * 转职改变：职业名/定位、六维基础属性重分配（百分比）、完整技能组（含一个标志技）、
 * 后续成长星（转职后等级上限 20→30）。
 * 只使用 SkillConfig 既有字段，不引入新战斗机制。
 */
import type { SkillConfig } from '../src/battle/types';

export interface TransferDef {
  id: string;                 // 新职业名（写入存档 classes[heroId]）
  heroId: string;
  name: string;
  line: string;               // 路线签
  role: string;               // 新四连定位
  desc: string;
  growth: [number, number, number, number, number, number]; // 力/魔/速/体/防/魔防
  mods: Partial<Record<'hpPct' | 'atkPct' | 'magPct' | 'defPct' | 'resPct' | 'spdPct', number>>;
  skills: [string, string, string]; // 转职后的完整技能组
  signature: string;          // 标志技id（展示用）
}

/** 转职标志技表（并入 SKILLS 供战斗与UI统一查询） */
export const TRANSFER_SKILLS: Record<string, SkillConfig> = {
  // 剑士·艾伦
  armyBreaker: { id: 'armyBreaker', name: '破军斩', kind: 'phys', power: 2.6, tag: 'none', comboPower: 0, cdTicks: 30, delay: -150, desc: '对破防目标+40%', bonusVsState: 'break', bonusPct: 0.4 },
  aegisBlade: { id: 'aegisBlade', name: '守护剑势', kind: 'buff', power: 0, tag: 'none', comboPower: 0, cdTicks: 40, delay: 0, desc: '全队防御+50% 24tick', teamBuff: { defPct: 0.5, duration: 24 } },
  // 格斗家·凛
  shadowStrike: { id: 'shadowStrike', name: '影袭', kind: 'phys', power: 2.4, tag: 'none', comboPower: 0, cdTicks: 25, delay: -150, desc: '对倒地目标+60%', bonusVsState: 'topple', bonusPct: 0.6 },
  windDance: { id: 'windDance', name: '疾风之舞', kind: 'buff', power: 0, tag: 'none', comboPower: 0, cdTicks: 40, delay: 0, desc: '全队攻击+30% 24tick', teamBuff: { atkPct: 0.3, duration: 24 } },
  // 枪兵·凯
  skyPiercer: { id: 'skyPiercer', name: '破天突刺', kind: 'phys', power: 2.8, tag: 'none', comboPower: 0, cdTicks: 30, delay: -150, desc: '对挑飞目标+80%', bonusVsState: 'launch', bonusPct: 0.8 },
  dragonScale: { id: 'dragonScale', name: '龙鳞庇护', kind: 'buff', power: 0, tag: 'none', comboPower: 0, cdTicks: 40, delay: 0, desc: '全队魔防+60% 24tick', teamBuff: { resPct: 0.6, duration: 24 } },
  // 重装兵·布隆
  oathWall: { id: 'oathWall', name: '誓约之墙', kind: 'heal', power: 0, tag: 'none', comboPower: 0, cdTicks: 50, delay: 0, desc: '全队回复12%HP', healPct: 0.12, healAll: true },
  judgement: { id: 'judgement', name: '裁决落锤', kind: 'phys', power: 2.4, tag: 'smash', comboPower: 140, cdTicks: 25, delay: -200, desc: '落地追击段·强力收尾' },
  // 治疗师·梅
  oracleLight: { id: 'oracleLight', name: '神谕之光', kind: 'heal', power: 0, tag: 'none', comboPower: 0, cdTicks: 60, delay: 0, desc: '全队回复30%HP', healPct: 0.3, healAll: true },
  divineWrath: { id: 'divineWrath', name: '圣罚', kind: 'magic', power: 2.2, tag: 'none', comboPower: 0, cdTicks: 25, delay: -100, desc: '对破防目标+40%', bonusVsState: 'break', bonusPct: 0.4 },
  // 法师·瑟蕾娜
  pyroclasm: { id: 'pyroclasm', name: '爆炎术', kind: 'magic', power: 2.8, tag: 'none', comboPower: 0, cdTicks: 30, delay: -150, desc: '全场最高单体魔法伤害' },
  timeAccel: { id: 'timeAccel', name: '时之加速', kind: 'buff', power: 0, tag: 'none', comboPower: 0, cdTicks: 40, delay: 0, desc: '全队攻击+20% 30tick', teamBuff: { atkPct: 0.2, duration: 30 } },
};

export const TRANSFERS: TransferDef[] = [
  // ── 剑士·艾伦 ──
  {
    id: '破军剑圣', heroId: 'swordsman', name: '破军剑圣', line: '剑圣·攻', role: '终极近战输出',
    desc: '剑之极意：破防与伤害合为一体。',
    growth: [5, 1, 4, 3, 2, 2],
    mods: { atkPct: 0.12, spdPct: 0.06, defPct: -0.04 },
    skills: ['armorBreak', 'galeSlash', 'armyBreaker'], signature: 'armyBreaker',
  },
  {
    id: '守护剑圣', heroId: 'swordsman', name: '守护剑圣', line: '剑圣·守', role: '反击型战士',
    desc: '剑不只为进攻，也为身后的同伴。',
    growth: [4, 1, 3, 4, 4, 3],
    mods: { defPct: 0.15, hpPct: 0.10, atkPct: -0.03 },
    skills: ['armorBreak', 'ironWill', 'aegisBlade'], signature: 'aegisBlade',
  },
  // ── 格斗家·凛 ──
  {
    id: '影袭刺客', heroId: 'fighter', name: '影袭刺客', line: '刺客·暗', role: '爆发暗杀',
    desc: '只在最合适的瞬间出手。',
    growth: [4, 1, 5, 2, 1, 2],
    mods: { atkPct: 0.12, spdPct: 0.08 },
    skills: ['legSweep', 'flurry', 'shadowStrike'], signature: 'shadowStrike',
  },
  {
    id: '疾风舞者', heroId: 'fighter', name: '疾风舞者', line: '刺客·舞', role: '敏捷辅助',
    desc: '以舞步带动全队的节奏。',
    growth: [3, 1, 5, 2, 2, 3],
    mods: { spdPct: 0.15, atkPct: 0.04 },
    skills: ['legSweep', 'focus', 'windDance'], signature: 'windDance',
  },
  // ── 枪兵·凯 ──
  {
    id: '破天枪圣', heroId: 'lancer', name: '破天枪圣', line: '龙骑·攻', role: '突进终结',
    desc: '一枪贯穿天穹。',
    growth: [5, 1, 4, 3, 2, 2],
    mods: { atkPct: 0.12, spdPct: 0.05 },
    skills: ['risingLance', 'pierce', 'skyPiercer'], signature: 'skyPiercer',
  },
  {
    id: '龙鳞骑士', heroId: 'lancer', name: '龙鳞骑士', line: '龙骑·守', role: '重装护卫',
    desc: '龙鳞加身，枪阵如墙。',
    growth: [3, 1, 2, 5, 4, 3],
    mods: { defPct: 0.14, hpPct: 0.12, atkPct: -0.04 },
    skills: ['risingLance', 'spinSweep', 'dragonScale'], signature: 'dragonScale',
  },
  // ── 重装兵·布隆 ──
  {
    id: '圣盾守誓者', heroId: 'guard', name: '圣盾守誓者', line: '骑士·守', role: '终极坦克',
    desc: '誓约在，盾就在。',
    growth: [3, 1, 2, 5, 5, 4],
    mods: { hpPct: 0.15, defPct: 0.12, atkPct: -0.05 },
    skills: ['shieldBash', 'guardField', 'oathWall'], signature: 'oathWall',
  },
  {
    id: '惩戒骑士', heroId: 'guard', name: '惩戒骑士', line: '骑士·罚', role: '攻守兼备',
    desc: '盾牌也可以是一柄锤。',
    growth: [4, 1, 2, 4, 4, 3],
    mods: { atkPct: 0.10, hpPct: 0.05 },
    skills: ['shieldBash', 'unyield', 'judgement'], signature: 'judgement',
  },
  // ── 治疗师·梅 ──
  {
    id: '神谕祭司', heroId: 'healer', name: '神谕祭司', line: '祭司·愈', role: '大治疗',
    desc: '听见远方祷声的人。',
    growth: [1, 5, 2, 3, 3, 5],
    mods: { magPct: 0.12, hpPct: 0.08, atkPct: -0.05 },
    skills: ['blessing', 'barrier', 'oracleLight'], signature: 'oracleLight',
  },
  {
    id: '圣罚祭司', heroId: 'healer', name: '圣罚祭司', line: '祭司·罚', role: '战斗辅助',
    desc: '祈祷与惩戒本是同源。',
    growth: [1, 5, 3, 2, 2, 4],
    mods: { magPct: 0.15 },
    skills: ['blessing', 'holyLight', 'divineWrath'], signature: 'divineWrath',
  },
  // ── 法师·瑟蕾娜 ──
  {
    id: '灼焰大法师', heroId: 'mage', name: '灼焰大法师', line: '法师·焰', role: '魔法大炮',
    desc: '火焰是最诚实的语言。',
    growth: [1, 5, 2, 2, 1, 5],
    mods: { magPct: 0.15, defPct: -0.05 },
    skills: ['elementBurst', 'fireball', 'pyroclasm'], signature: 'pyroclasm',
  },
  {
    id: '时空咏者', heroId: 'mage', name: '时空咏者', line: '法师·时', role: '节奏掌控',
    desc: '让时间站在队友这边。',
    growth: [1, 5, 4, 2, 1, 4],
    mods: { spdPct: 0.12, magPct: 0.08, hpPct: 0.04 },
    skills: ['elementBurst', 'fireWall', 'timeAccel'], signature: 'timeAccel',
  },
];

export function transfersOf(heroId: string): TransferDef[] {
  return TRANSFERS.filter(t => t.heroId === heroId);
}

export function transferById(id: string): TransferDef | undefined {
  return TRANSFERS.find(t => t.id === id);
}
