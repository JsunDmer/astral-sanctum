/**
 * Demo战斗的全部数值配置。
 * 为什么集中在此：设计文档要求所有参数走配置，调平衡时只改这一个文件。
 * 数值来源：docs/game-design-complete.md 第二章战斗示例 + 第五章技能示例。
 */
import type { CharacterConfig, BossConfig, SkillConfig } from '../src/battle/types';

/** ATB与战斗规则常量 */
export const RULES = {
  gaugeMax: 1000,          // 行动槽上限，满则获得行动权
  bossPreviewAt: 700,      // Boss槽值达70%显示技能预告
  benchGaugeRate: 0.6,     // 后备在场下按60%速度累积行动槽
  benchRegenInterval: 10,  // 后备每10tick回复5%HP
  benchRegenPct: 0.05,
  switchRetainGauge: 300,  // 切换离场的前卫保留300槽值
  switchCooldown: 30,      // 同一槽位切换冷却(tick)
  entryCooldown: 20,       // 同一角色入场技内置冷却(tick)
  basicRetainGauge: 200,   // 普攻后保留槽值
  itemRetainGauge: 100,
  berserkAfter: 600,       // 超过600tick进入狂暴计时
  berserkEvery: 100,       // 之后每100tick Boss速度+10%
  berserkStep: 0.1,
  comboPointsMax: 3,
} as const;

/** 素质四连各段位效果（设计文档2.2.1） */
export const COMBO = {
  // 破防无技能标签：任意攻击按「威力×100」累积破防值，满韧性自动触发
  breakDefDown: 0.30,       // 破防期间防御-30%（不叠层）
  breakDuration: 30,
  toppleDmgUp: 0.20,        // 倒地受伤+20%，冻结行动槽
  toppleDuration: 12,       // 窗口短：能否接上挑飞取决于行动顺序（SPD）
  launchDmgUp: 0.50,        // 挑飞受伤+50%，继续冻结
  launchDuration: 8,        // 更短：落地追击需要预判槽值排程
  smashMultiplier: 3.0,     // 落地追击技能倍率×3
  smashKnockback: 300,      // Boss行动槽击退
  exhaustDefDown: 0.20,     // 力竭防御-20%
  exhaustDuration: 30,
  immunityDuration: 40,     // 四连完成后的连携免疫期
  immunityToughBonus: 0.5,  // 免疫期韧性+50%，且只能推进到破防
} as const;

/** 我方6人阵容（3前卫+各1后备），键名即单位id */
export const PARTY: Record<string, CharacterConfig> = {
  swordsman: {
    id: 'swordsman', name: '剑士·艾伦', cls: '剑圣', color: '#e05a4e',
    spd: 110, hp: 1600, atk: 150, mag: 30, def: 25, res: 18,
    slot: 0, front: true,
    basic: { power: 0.8 },
    skills: ['armorBreak', 'galeSlash', 'ironWill'],
    entry: { id: 'entrySword', name: '入场·裂甲', tag: 'none', power: 0.6, comboPower: 0 },
  },
  fighter: {
    id: 'fighter', name: '格斗家·凛', cls: '刺客', color: '#e0a44e',
    spd: 100, hp: 1400, atk: 140, mag: 25, def: 20, res: 15,
    slot: 1, front: true,
    basic: { power: 0.8 },
    skills: ['legSweep', 'flurry', 'focus'],
    entry: { id: 'entryFist', name: '入场·扫堂腿', tag: 'topple', power: 0.6, comboPower: 80 },
  },
  lancer: {
    id: 'lancer', name: '枪兵·凯', cls: '龙骑', color: '#4e9de0',
    spd: 95, hp: 1500, atk: 145, mag: 30, def: 22, res: 16,
    slot: 2, front: true,
    basic: { power: 0.8 },
    skills: ['risingLance', 'pierce', 'spinSweep'],
    entry: { id: 'entryLance', name: '入场·挑枪', tag: 'launch', power: 0.6, comboPower: 90 },
  },
  guard: {
    id: 'guard', name: '重装兵·布隆', cls: '骑士', color: '#7a8494',
    spd: 80, hp: 2200, atk: 110, mag: 20, def: 45, res: 30,
    slot: 0, front: false,
    basic: { power: 0.8 },
    skills: ['shieldBash', 'guardField', 'unyield'],
    entry: { id: 'entryShield', name: '入场·盾击', tag: 'smash', power: 0.6, comboPower: 130 },
  },
  healer: {
    id: 'healer', name: '治疗师·梅', cls: '祭司', color: '#5ec98a',
    spd: 90, hp: 1200, atk: 60, mag: 130, def: 15, res: 35,
    slot: 1, front: false,
    basic: { power: 0.8 },
    skills: ['blessing', 'holyLight', 'barrier'],
    entry: { id: 'entryBless', name: '入场·祝福', tag: 'none', power: 0, comboPower: 0, healPct: 0.12 },
  },
  mage: {
    id: 'mage', name: '法师·瑟蕾娜', cls: '元素法师', color: '#a06ee0',
    spd: 85, hp: 1100, atk: 50, mag: 150, def: 12, res: 32,
    slot: 2, front: false,
    basic: { power: 0.8 },
    skills: ['elementBurst', 'fireball', 'fireWall'],
    entry: { id: 'entryArrow', name: '入场·魔力箭', tag: 'topple', power: 0.6, comboPower: 90 },
  },
};

/** 技能表：段位标签只有 倒地/挑飞/落地，破防靠任意攻击累积（设计文档2.2.2） */
export const SKILLS: Record<string, SkillConfig> = {
  // 剑士（剑圣）
  armorBreak: { id: 'armorBreak', name: '碎甲击', kind: 'phys', power: 1.2, tag: 'none', comboPower: 0, cdTicks: 0, delay: 0, desc: '重击，大量累积破防值' },
  galeSlash: { id: 'galeSlash', name: '疾风斩', kind: 'phys', power: 1.8, tag: 'none', comboPower: 0, cdTicks: 0, delay: -100, desc: '高伤，对破防目标+30%', bonusVsState: 'break', bonusPct: 0.3 },
  ironWill: { id: 'ironWill', name: '铁壁', kind: 'buff', power: 0, tag: 'none', comboPower: 0, cdTicks: 40, delay: 0, desc: '自身防御+50% 20tick', selfBuff: { defPct: 0.5, duration: 20 } },
  // 格斗家（刺客）：倒地位
  legSweep: { id: 'legSweep', name: '绊腿', kind: 'phys', power: 1.3, tag: 'topple', comboPower: 100, cdTicks: 30, delay: -200, desc: '倒地段，延迟Boss行动' },
  flurry: { id: 'flurry', name: '连打', kind: 'phys', power: 3.0, tag: 'none', comboPower: 0, cdTicks: 20, delay: -100, desc: '多段高伤' },
  focus: { id: 'focus', name: '气合', kind: 'buff', power: 0, tag: 'none', comboPower: 0, cdTicks: 30, delay: 0, desc: '自身攻击+40% 20tick', selfBuff: { atkPct: 0.4, duration: 20 } },
  // 枪兵（龙骑）：挑飞位
  risingLance: { id: 'risingLance', name: '升龙枪', kind: 'phys', power: 1.4, tag: 'launch', comboPower: 110, cdTicks: 30, delay: -200, desc: '挑飞段' },
  pierce: { id: 'pierce', name: '突刺', kind: 'phys', power: 2.0, tag: 'none', comboPower: 0, cdTicks: 0, delay: -100, desc: '高伤，对挑飞目标+50%', bonusVsState: 'launch', bonusPct: 0.5 },
  spinSweep: { id: 'spinSweep', name: '回旋扫', kind: 'phys', power: 1.0, tag: 'none', comboPower: 0, cdTicks: 0, delay: 0, desc: '低耗输出，稳定累积破防' },
  // 重装兵（骑士）：追击位+坦克
  shieldBash: { id: 'shieldBash', name: '落盾击', kind: 'phys', power: 1.5, tag: 'smash', comboPower: 130, cdTicks: 0, delay: -200, desc: '落地追击段' },
  guardField: { id: 'guardField', name: '守护领域', kind: 'buff', power: 0, tag: 'none', comboPower: 0, cdTicks: 40, delay: 0, desc: '全队防御+40% 20tick', teamBuff: { defPct: 0.4, duration: 20 } },
  unyield: { id: 'unyield', name: '不屈', kind: 'heal', power: 0, tag: 'none', comboPower: 0, cdTicks: 60, delay: 0, desc: '自身回复30%HP', healPct: 0.3 },
  // 治疗师（祭司）
  blessing: { id: 'blessing', name: '祝福', kind: 'heal', power: 0, tag: 'none', comboPower: 0, cdTicks: 20, delay: 0, desc: '全队回复15%HP', healPct: 0.15, healAll: true },
  holyLight: { id: 'holyLight', name: '圣光', kind: 'magic', power: 1.5, tag: 'none', comboPower: 0, cdTicks: 0, delay: -50, desc: '魔法输出' },
  barrier: { id: 'barrier', name: '圣盾', kind: 'buff', power: 0, tag: 'none', comboPower: 0, cdTicks: 40, delay: 0, desc: '全队魔防+50% 20tick', teamBuff: { resPct: 0.5, duration: 20 } },
  // 法师（元素法师）：魔法挑飞位
  elementBurst: { id: 'elementBurst', name: '元素爆发', kind: 'magic', power: 1.4, tag: 'launch', comboPower: 110, cdTicks: 30, delay: -200, desc: '魔法挑飞段' },
  fireball: { id: 'fireball', name: '火球术', kind: 'magic', power: 1.8, tag: 'none', comboPower: 0, cdTicks: 0, delay: -50, desc: '魔法高伤' },
  fireWall: { id: 'fireWall', name: '炎之壁', kind: 'buff', power: 0, tag: 'none', comboPower: 0, cdTicks: 40, delay: 0, desc: '全队攻击+25% 20tick', teamBuff: { atkPct: 0.25, duration: 20 } },
};

/** Boss：铁壁守卫（重甲型：破防值门槛高、倒地韧性低），设计文档2.2.4 */
export const BOSS: BossConfig = {
  id: 'boss', name: '铁壁守卫', color: '#c0392b',
  spd: 120, hp: 8000, atk: 150, def: 120, res: 60,
  toughness: { break: 180, topple: 80, launch: 100, smash: 120 },
  skills: [
    { id: 'bossCleave', name: '普通劈砍', power: 1.0, target: 'single', delay: 0, desc: '单体攻击' },
    { id: 'bossSweep', name: '横扫', power: 0.6, target: 'all', delay: -200, desc: '全体攻击' },
    { id: 'bossRecover', name: '回复架势', power: 0, target: 'self', delay: 0, clearsBreak: true, selfDefBuff: 0.2, desc: '清除破防并强化自身' },
  ],
};