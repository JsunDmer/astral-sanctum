/**
 * 敌种数据表（设计文档2.2.4韧性剖面 + 6.1塔层结构）。
 * 四种剖面让四连路径产生分歧：
 *   重甲型：破防韧性高、倒地韧性低（多攒一会儿，连携打得长）
 *   巨躯型：倒地免疫，破防→挑飞短路径，追击倍率降为2.0
 *   飞行型：挑飞免疫，倒地→落地短路径，追击倍率降为2.2
 *   灵体型：破防免疫，无法连携——纯输出与续航的硬仗
 * 数值为第1层基准值；M2的爬塔难度公式在生成遭遇时缩放。
 */
import type { BossConfig } from '../src/battle/types';

export const ENEMIES: Record<string, BossConfig> = {
  skeleton: {
    id: 'skeleton', name: '骷髅战士', title: '训练区的游荡者', color: '#c9c2a8',
    profile: 'normal', hue: 0,
    spd: 105, hp: 3200, atk: 104, def: 60, res: 30,
    toughness: { break: 180, topple: 80, launch: 100, smash: 120 },
    skills: [
      { id: 'sklSlash', name: '锈剑劈砍', power: 1.0, target: 'single', delay: 0, desc: '单体攻击' },
      { id: 'sklFlurry', name: '乱挥', power: 0.5, target: 'all', delay: -150, desc: '全体攻击' },
    ],
  },
  stoneGuard: {
    id: 'stoneGuard', name: '岩石傀儡', title: '苔藓覆盖的守卫', color: '#8a9a6a',
    profile: 'heavy', hue: -50,
    spd: 90, hp: 5200, atk: 127, def: 100, res: 40,
    toughness: { break: 260, topple: 60, launch: 100, smash: 120 },
    skills: [
      { id: 'stnFist', name: '岩拳', power: 1.0, target: 'single', delay: 0, desc: '单体攻击' },
      { id: 'stnQuake', name: '震地', power: 0.6, target: 'all', delay: -200, desc: '全体攻击' },
      { id: 'stnHarden', name: '岩化', power: 0, target: 'self', delay: 0, clearsBreak: true, selfDefBuff: 0.3, desc: '清除破防并增防' },
    ],
  },
  gargoyle: {
    id: 'gargoyle', name: '石像鬼', title: '盘旋的哨兵', color: '#6ab08a',
    profile: 'flying', hue: 90,
    spd: 115, hp: 4200, atk: 138, def: 80, res: 50,
    toughness: { break: 200, topple: 70, launch: 0, smash: 110 },
    comboImmune: ['launch'], smashMul: 2.2,
    skills: [
      { id: 'garDive', name: '俯冲', power: 1.1, target: 'single', delay: 0, desc: '单体攻击' },
      { id: 'garWind', name: '翼风', power: 0.6, target: 'all', delay: -200, desc: '全体攻击' },
    ],
  },
  wraith: {
    id: 'wraith', name: '怨灵', title: '不散的执念', color: '#8ab8d8',
    profile: 'spirit', hue: 180,
    spd: 110, hp: 3800, atk: 150, def: 90, res: 60,
    toughness: { break: 0, topple: 60, launch: 100, smash: 120 },
    comboImmune: ['break'],
    skills: [
      { id: 'wraBolt', name: '怨念弹', power: 1.0, target: 'single', delay: 0, desc: '单体攻击' },
      { id: 'wraSiphon', name: '噬魂', power: 0.55, target: 'all', delay: -150, desc: '全体攻击' },
    ],
  },
  colossus: {
    id: 'colossus', name: '远古巨像', title: '沉睡的巨物', color: '#b06a3e',
    profile: 'colossus', hue: 30,
    spd: 85, hp: 9000, atk: 173, def: 110, res: 50,
    toughness: { break: 220, topple: 0, launch: 90, smash: 110 },
    comboImmune: ['topple'], smashMul: 2.0,
    skills: [
      { id: 'colFist', name: '巨拳', power: 1.0, target: 'single', delay: 0, desc: '单体攻击' },
      { id: 'colStomp', name: '踏地', power: 0.6, target: 'all', delay: -200, desc: '全体攻击' },
      { id: 'colRecover', name: '回复架势', power: 0, target: 'self', delay: 0, clearsBreak: true, selfDefBuff: 0.2, desc: '清除破防并强化自身' },
    ],
  },
  ironGuard: {
    id: 'ironGuard', name: '铁壁守卫', title: '遗迹的看守者', color: '#c0392b',
    profile: 'heavy', hue: 0,
    spd: 120, hp: 8000, atk: 175, def: 120, res: 60,
    toughness: { break: 180, topple: 80, launch: 100, smash: 120 },
    skills: [
      { id: 'bossCleave', name: '普通劈砍', power: 1.0, target: 'single', delay: 0, desc: '单体攻击' },
      { id: 'bossSweep', name: '横扫', power: 0.6, target: 'all', delay: -200, desc: '全体攻击' },
      { id: 'bossRecover', name: '回复架势', power: 0, target: 'self', delay: 0, clearsBreak: true, selfDefBuff: 0.2, desc: '清除破防并强化自身' },
    ],
  },
  wyvern: {
    id: 'wyvern', name: '双足飞龙', title: '高塔的捕食者', color: '#5aa8c9',
    profile: 'flying', hue: 140,
    spd: 130, hp: 5000, atk: 168, def: 85, res: 55,
    toughness: { break: 240, topple: 85, launch: 0, smash: 130 },
    comboImmune: ['launch'], smashMul: 2.2,
    skills: [
      { id: 'wyvDive', name: '俯冲突袭', power: 1.15, target: 'single', delay: -50, desc: '高速单体攻击' },
      { id: 'wyvGale', name: '翼刃风暴', power: 0.65, target: 'all', delay: -200, desc: '全体攻击' },
    ],
  },
  lich: {
    id: 'lich', name: '巫妖', title: '不灭的施法者', color: '#9a6ee0',
    profile: 'spirit', hue: 210,
    spd: 100, hp: 4600, atk: 172, def: 70, res: 85,
    toughness: { break: 0, topple: 70, launch: 110, smash: 130 },
    comboImmune: ['break'],
    skills: [
      { id: 'lichBolt', name: '暗蚀', power: 1.1, target: 'single', delay: 0, desc: '暗影单体攻击' },
      { id: 'lichCurse', name: '枯萎诅咒', power: 0.6, target: 'all', delay: -150, desc: '全体攻击' },
    ],
  },
  lavaGolem: {
    id: 'lavaGolem', name: '熔岩魔像', title: '地脉的怒火', color: '#e07a3e',
    profile: 'heavy', hue: -80,
    spd: 95, hp: 6800, atk: 188, def: 125, res: 70,
    toughness: { break: 300, topple: 75, launch: 110, smash: 130 },
    skills: [
      { id: 'lavaFist', name: '熔岩拳', power: 1.05, target: 'single', delay: 0, desc: '单体攻击' },
      { id: 'lavaErupt', name: '熔岩喷发', power: 0.65, target: 'all', delay: -200, desc: '全体攻击' },
      { id: 'lavaHarden', name: '凝壳', power: 0, target: 'self', delay: 0, clearsBreak: true, selfDefBuff: 0.25, desc: '清除破防并增防' },
    ],
  },
  abyssLord: {
    id: 'abyssLord', name: '深渊之主', title: '塔顶的执掌者', color: '#d84a8a',
    profile: 'colossus', hue: 260,
    spd: 110, hp: 20000, atk: 200, def: 130, res: 80,
    toughness: { break: 260, topple: 0, launch: 100, smash: 130 },
    comboImmune: ['topple'], smashMul: 2.0,
    skills: [
      { id: 'abyssCleave', name: '深渊之刃', power: 1.0, target: 'single', delay: 0, desc: '单体攻击' },
      { id: 'abyssWave', name: '深渊潮汐', power: 0.7, target: 'all', delay: -200, desc: '全体攻击' },
      { id: 'abyssRecover', name: '深渊回响', power: 0, target: 'self', delay: 0, clearsBreak: true, selfDefBuff: 0.25, desc: '清除破防并强化自身' },
    ],
  },
};
