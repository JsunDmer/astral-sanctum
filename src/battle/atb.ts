/**
 * ATB时间轴引擎（设计文档2.1）。
 * 确定性模拟：计算每个单位槽满所需tick，取最小者推进，不依赖帧率。
 */
import { RULES } from '../../config/battle';
import type { BattleState, Unit } from './types';
import { teamSpeedMul } from './traits';

/** 单位每tick的槽值增量。后备60%，Boss冻结时为0 */
export function gaugeRate(s: BattleState, unitId: string): number {
  if (unitId === s.boss.cfg.id) {
    return s.boss.frozen ? 0 : s.boss.cfg.spd * s.boss.spdMul;
  }
  const u = s.units.find(x => x.cfg.id === unitId)!;
  // 特性「战术指挥」的光环速度加成
  return u.cfg.spd * (u.front ? 1 : RULES.benchGaugeRate) * teamSpeedMul(s);
}

/** 距离槽满还需多少tick；已死单位返回Infinity */
export function ticksToReady(s: BattleState, unitId: string): number {
  if (unitId === s.boss.cfg.id) {
    const rate = gaugeRate(s, unitId);
    if (rate <= 0) return Infinity;
    return Math.max(0, (RULES.gaugeMax - s.boss.gauge) / rate);
  }
  const u = s.units.find(x => x.cfg.id === unitId)!;
  if (!u.alive) return Infinity;
  const rate = gaugeRate(s, unitId);
  return Math.max(0, (RULES.gaugeMax - u.gauge) / rate);
}

/**
 * 推进时间到下一个行动点。
 * 同时满槽的排序：槽溢出量 > SPD > 前卫优先于Boss（设计文档2.1.1）。
 * 返回获得行动权的单位id；Boss获得行动权时由调用方执行Boss回合。
 */
export function advanceToNextActor(s: BattleState): string {
  const candidates = [
    ...s.units.filter(u => u.alive).map(u => u.cfg.id),
    s.boss.cfg.id,
  ];
  let best = candidates[0];
  let bestT = Infinity;
  for (const id of candidates) {
    const t = ticksToReady(s, id);
    if (t < bestT || (t === bestT && tieBreak(s, id, best))) {
      best = id; bestT = t;
    }
  }
  applyTicks(s, bestT);
  // 浮点误差保护：把胜出者的槽值精确置满
  if (best === s.boss.cfg.id) s.boss.gauge = RULES.gaugeMax;
  else s.units.find(u => u.cfg.id === best)!.gauge = RULES.gaugeMax;
  return best;
}

function tieBreak(s: BattleState, a: string, b: string): boolean {
  const spdOf = (id: string) => id === s.boss.cfg.id
    ? s.boss.cfg.spd * s.boss.spdMul
    : s.units.find(u => u.cfg.id === id)!.cfg.spd;
  if (spdOf(a) !== spdOf(b)) return spdOf(a) > spdOf(b);
  return b === s.boss.cfg.id; // 玩家优先于Boss
}

/** 时间流动dt：槽值累积、冷却递减、后备回血、状态到期、狂暴 */
export function applyTicks(s: BattleState, dt: number): void {
  const before = s.tick;
  s.tick += dt;
  for (const u of s.units) {
    if (!u.alive) continue;
    u.gauge += gaugeRate(s, u.cfg.id) * dt;
    for (const k of Object.keys(u.cooldowns)) {
      u.cooldowns[k] = Math.max(0, u.cooldowns[k] - dt);
    }
    u.buffs = u.buffs.filter(b => b.until > s.tick);
    if (!u.front) benchRegen(s, u, before, s.tick);
  }
  if (!s.boss.frozen) s.boss.gauge += gaugeRate(s, s.boss.cfg.id) * dt;
  applyBerserk(s, before, s.tick);
}

/** 后备休整：每满10tick回复5%HP（按跨越的整10tick边界数计） */
function benchRegen(s: BattleState, u: Unit, from: number, to: number): void {
  const n = Math.floor(to / RULES.benchRegenInterval) - Math.floor(from / RULES.benchRegenInterval);
  if (n > 0 && u.hp > 0) {
    u.hp = Math.min(u.maxHp, u.hp + u.maxHp * RULES.benchRegenPct * n);
  }
}

/** 狂暴：600tick后每100tick Boss速度+10%，防止无限拖延（设计文档2.1.3） */
function applyBerserk(s: BattleState, from: number, to: number): void {
  const step = (t: number) => t <= RULES.berserkAfter ? 0
    : Math.floor((t - RULES.berserkAfter - 1e-9) / RULES.berserkEvery) + 1;
  const gained = step(to) - step(from);
  if (gained > 0) s.boss.spdMul += RULES.berserkStep * gained;
}