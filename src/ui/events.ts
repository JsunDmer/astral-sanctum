/**
 * 战斗事件推导：对比前后两帧BattleState，生成视觉事件（动画/飘字/震屏）。
 * 为什么不改引擎：战斗逻辑已被31个测试锁定，渲染层只读状态，
 * 通过diff推断"谁攻击了/谁掉血了/段位推进了"，保持逻辑与表现分离。
 */
import type { BattleState } from '../battle/types';
import { SKILLS } from '../../config/battle';

export type FxEvent =
  | { kind: 'attack'; unitId: string; style?: 'phys' | 'magic' } // 玩家单位出手（区分物理/魔法）
  | { kind: 'buff'; targetId: string }                           // 己方获得增益护盾
  | { kind: 'bossAttack'; skillName?: string }                   // Boss出手（附带技能名供横幅播报）
  | { kind: 'damage'; targetId: string; amount: number; crit?: boolean; style?: 'phys' | 'magic' }
  | { kind: 'heal'; targetId: string; amount: number }
  | { kind: 'combo'; tag: string }                               // 段位推进（破防/倒地/挑飞）
  | { kind: 'smash' }                                            // 四连完成：大震屏
  | { kind: 'burst'; unitId: string }                            // 消耗连携点释放星辉连携
  | { kind: 'death'; unitId: string }
  | { kind: 'switch'; outId: string; inId: string };

const MAGIC_SKILL_NAMES = new Set(Object.values(SKILLS).filter(s => s.kind === 'magic').map(s => s.name));

/** 对比prev/next生成事件列表。prev为null（首帧）不产生事件 */
export function diffEvents(prev: BattleState | null, next: BattleState): FxEvent[] {
  if (!prev) return [];
  const ev: FxEvent[] = [];

  // 从新增日志判断本次是否为魔法攻击（仅魔法施法时附带 style:'magic'，保持物理事件结构向后兼容）
  const newLogs = next.log.slice(prev.log.length);
  const isMagicCast = newLogs.some(l => l.kind === 'player' && Array.from(MAGIC_SKILL_NAMES).some(nm => l.text.includes(nm)));

  // 出手判定：行动槽从满值跌到<1000=刚执行完指令（普攻/技能）
  for (const u of next.units) {
    const p = prev.units.find(x => x.cfg.id === u.cfg.id)!;
    if (p.gauge >= 1000 && u.gauge < 1000 && u.alive) {
      ev.push(isMagicCast ? { kind: 'attack', unitId: u.cfg.id, style: 'magic' } : { kind: 'attack', unitId: u.cfg.id });
    }
    // 新获得 Buff（护盾/强化）
    if (u.buffs.length > p.buffs.length && u.alive) {
      ev.push({ kind: 'buff', targetId: u.cfg.id });
    }
    // 前后卫身份互换=切换
    if (p.front && !u.front && u.alive) {
      const inU = next.units.find(x => x.cfg.slot === u.cfg.slot && x.cfg.id !== u.cfg.id && x.front);
      if (inU) ev.push({ kind: 'switch', outId: u.cfg.id, inId: inU.cfg.id });
    }
    if (p.alive && !u.alive) ev.push({ kind: 'death', unitId: u.cfg.id });
    const lost = p.hp - u.hp;
    if (lost > 0.5) ev.push({ kind: 'damage', targetId: u.cfg.id, amount: Math.round(lost) });
    const gained = u.hp - p.hp;
    if (gained > 0.5 && u.alive) ev.push({ kind: 'heal', targetId: u.cfg.id, amount: Math.round(gained) });
  }

  const pb = prev.boss, nb = next.boss;
  if (pb.gauge >= 1000 && nb.gauge < 1000) {
    const sk = pb.cfg.skills[pb.nextSkillIdx] ?? pb.cfg.skills[0];
    ev.push({ kind: 'bossAttack', skillName: sk?.name });
  }
  const bossLost = pb.hp - nb.hp;
  if (bossLost > 0.5) {
    ev.push(isMagicCast
      ? { kind: 'damage', targetId: 'boss', amount: Math.round(bossLost), style: 'magic' }
      : { kind: 'damage', targetId: 'boss', amount: Math.round(bossLost) });
  }

  // 连携点消耗：星辉连携爆发
  if (prev.comboPoints > next.comboPoints) {
    ev.push({ kind: 'burst', unitId: next.activeUnitId ?? prev.activeUnitId ?? '' });
  }

  // 段位推进
  if (nb.comboState !== pb.comboState && nb.comboState !== 'none') {
    ev.push({ kind: 'combo', tag: nb.comboState });
  }
  // 四连完成：状态从挑飞清零且免疫期开始
  if (pb.comboState === 'launch' && nb.comboState === 'none' && nb.immuneUntil > pb.immuneUntil) {
    ev.push({ kind: 'smash' });
  }
  return ev;
}