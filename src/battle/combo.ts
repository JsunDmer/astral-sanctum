/**
 * 素质四连状态机（设计文档2.2）。
 * Boss连携状态：none→break→topple→launch→(smash瞬时)→none。
 * 破防无技能标签：任意攻击按威力累积破防值，满韧性自动触发；
 * 倒地/挑飞/落地需要对应标签技能，连携强度P与韧性T比较：P≥T立即推进，否则累积。
 * 倒地/挑飞窗口很短（12/8 tick），能否接上取决于行动顺序（SPD），这是策略核心。
 */
import { COMBO, RULES } from '../../config/battle';
import { COMBO_ORDER, type BattleState, type BossConfig, type BossState, type ComboTag } from './types';
import { addLog } from './state';

/** 该段位是否被敌种永久免疫（设计文档2.2.4） */
export function isStageImmune(cfg: BossConfig, tag: ComboTag): boolean {
  return (cfg.comboImmune ?? []).includes(tag);
}

/**
 * 当前局面下应推进的下一个段位：跳过被免疫的段位。
 * 无连携状态时返回首个非免疫段（通常为破防）；破防免疫（灵体）返回undefined——无法开启连携。
 */
export function nextAdvanceableStage(b: BossState): ComboTag | undefined {
  const cur = COMBO_ORDER.indexOf(b.comboState);
  if (cur === 0) return isStageImmune(b.cfg, 'break') ? undefined : 'break';
  for (const t of COMBO_ORDER.slice(cur + 1)) {
    if (!isStageImmune(b.cfg, t)) return t;
  }
  return undefined;
}

/** 落地追击倍率：敌种覆盖（巨躯2.0、飞行2.2）叠加遗物加成，默认3.0 */
export function smashMulOf(s: BattleState): number {
  return (s.boss.cfg.smashMul ?? COMBO.smashMultiplier) + s.mods.smashMulExtra;
}

const DURATIONS: Record<ComboTag, number> = {
  none: 0, break: COMBO.breakDuration, topple: COMBO.toppleDuration,
  launch: COMBO.launchDuration, smash: 0,
};

/** 攻击的破防累积值：威力×100（普攻0.8→80，重技能1.8→180） */
export function breakPowerOf(power: number): number {
  return Math.round(power * 100);
}

/**
 * 攻击类行动命中后调用：按威力累积破防值。
 * 仅在未破防时累积；免疫期韧性+50%（设计文档2.2.3）。
 * 灵体型（magicBreakOnly）：免疫物理破防，但魔法/星辉攻击可造成 200% 破防效率！
 */
export function addBreakPower(s: BattleState, power: number, isMagic = false): void {
  if (power <= 0) return;
  const b = s.boss;
  if (b.comboState !== 'none') return;
  if (isStageImmune(b.cfg, 'break')) return;
  if (b.cfg.magicBreakOnly && !isMagic) {
    addLog(s, '灵体免疫物理破防（需魔法或星辉攻击破盾）', 'combo');
    return;
  }

  const immune = s.tick < b.immuneUntil;
  const tough = b.cfg.toughness.break * (immune ? 1 + COMBO.immunityToughBonus : 1);
  const magicMul = b.cfg.magicBreakOnly && isMagic ? 2.0 : 1.0;
  const modMul = 1 + s.mods.breakPowerPct + (isMagic ? s.mods.magicDmgPct * 0.5 : 0);
  b.accum.break += Math.round(breakPowerOf(power) * magicMul * modMul);
  if (b.accum.break < tough) {
    addLog(s, `${b.cfg.magicBreakOnly ? '✦ 魔攻破防 ' : '破防值累积 '}${Math.round(b.accum.break)}/${Math.round(tough)}`, 'combo');
    return;
  }
  b.accum.break = 0;
  b.comboState = 'break';
  b.frozen = false;
  b.comboUntil = s.tick + COMBO.breakDuration;
  addLog(s, '🔥 触发破防！Boss防御-30%', 'combo');
}

/**
 * 带段位标签的技能推进倒地/挑飞/落地。返回是否触发了段位。
 * 规则（2.2.2）：只有当前段位的下一段能推进；跳段/低段不推进不惩罚；
 * 免疫期韧性+50%且封顶破防（破防走addBreakPower，不经过这里）。
 */
export function tryComboAdvance(s: BattleState, tag: ComboTag, power: number): boolean {
  if (tag === 'none' || tag === 'break' || power <= 0) return false;
  const b = s.boss;
  if (b.comboState === 'none') return false; // 连携必须由破防开启（灵体因此无法被连携）
  if (isStageImmune(b.cfg, tag)) return false;
  const cur = COMBO_ORDER.indexOf(b.comboState);
  const want = COMBO_ORDER.indexOf(tag);
  if (want <= cur) return false;
  // 允许跳段，但中间段位必须全部免疫（巨躯跳过倒地、飞行跳过挑飞）
  for (let i = cur + 1; i < want; i++) {
    if (!isStageImmune(b.cfg, COMBO_ORDER[i])) return false;
  }
  const immune = s.tick < b.immuneUntil;
  if (immune) return false;

  const tough = b.cfg.toughness[tag];
  b.accum[tag] += power;
  if (b.accum[tag] < tough) {
    addLog(s, `${labelOf(tag)}累积 ${Math.round(b.accum[tag])}/${Math.round(tough)}`, 'combo');
    return false;
  }
  b.accum[tag] = 0;

  if (tag === 'smash') {
    // 落地追击：瞬时爆发后清零，进入免疫期与力竭（2.2.3）；冰霜追击遗物额外击退与延长力竭
    b.comboState = 'none'; b.comboUntil = 0;
    b.frozen = false;
    b.gauge = Math.max(0, b.gauge - COMBO.smashKnockback - s.mods.smashKnockExtra);
    b.immuneUntil = s.tick + COMBO.immunityDuration;
    b.exhaustUntil = s.tick + COMBO.exhaustDuration + (s.mods.smashKnockExtra > 0 ? 12 : 0);
    s.comboPoints = Math.min(RULES.comboPointsMax, s.comboPoints + 1);
    if (s.stats) s.stats.smashes += 1;
    if (s.mods.healOnSmashPct > 0) {
      for (const u of s.units) {
        if (u.alive) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * s.mods.healOnSmashPct);
      }
    }
    addLog(s, '💥 四重连携完成！落地追击！Boss力竭，获得1连携点', 'combo');
    return true;
  }

  b.comboState = tag;
  const extra = tag === 'topple' || tag === 'launch' ? s.mods.windowExtra : 0;
  b.comboUntil = s.tick + DURATIONS[tag] + extra;
  b.frozen = tag === 'topple' || tag === 'launch';
  addLog(s, `🔥 触发${labelOf(tag)}！${b.frozen ? 'Boss行动槽冻结' : ''}`, 'combo');
  return true;
}

function labelOf(tag: ComboTag): string {
  return { none: '', break: '破防', topple: '倒地', launch: '挑飞', smash: '落地' }[tag];
}

/** 每tick调用：当前段位到期则回退到无（2.2.2时间限制） */
export function comboExpired(s: BattleState): void {
  const b = s.boss;
  if (b.comboState !== 'none' && s.tick >= b.comboUntil) {
    addLog(s, `${labelOf(b.comboState)}状态消退`, 'combo');
    b.comboState = 'none'; b.frozen = false;
  }
}

/** Boss有效防御：破防减防 + 力竭减防 + 回复架势增防 */
export function bossEffectiveDef(s: BattleState): number {
  const b = s.boss;
  let mul = 1;
  if (b.comboState !== 'none') {
    // 破防减防在后续段位持续生效（连携期间防御都被压制）；遗物可再压低
    mul -= COMBO.breakDefDown + s.mods.breakDefDownExtra;
  }
  if (s.tick < b.exhaustUntil) mul -= COMBO.exhaustDefDown;
  if (s.tick < b.defBuffUntil) mul += 0.2;
  return b.cfg.def * Math.max(0, mul);
}

/** Boss受伤倍率：倒地+20%，挑飞再+50%（乘算），连携窗口再叠加遗物 comboDmgPct */
export function bossDamageTakenMul(s: BattleState): number {
  const st = s.boss.comboState;
  let mul = 1;
  if (st !== 'none' && s.mods.comboDmgPct > 0) mul *= 1 + s.mods.comboDmgPct;
  if (st === 'topple' || st === 'launch') mul *= 1 + COMBO.toppleDmgUp;
  if (st === 'launch') mul *= 1 + COMBO.launchDmgUp;
  return mul;
}

/** 清除破防（Boss回复架势）：连携回退，冻结解除 */
export function clearBreak(s: BattleState): void {
  const b = s.boss;
  if (b.comboState === 'break') {
    b.comboState = 'none'; b.frozen = false;
    b.accum.break = 0;
    addLog(s, 'Boss回复架势，破防被清除！', 'boss');
  }
}
