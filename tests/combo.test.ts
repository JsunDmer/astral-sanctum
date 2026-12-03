import { describe, it, expect } from 'vitest';
import { createBattle } from '../src/battle/state';
import { addBreakPower, tryComboAdvance, bossEffectiveDef, bossDamageTakenMul, comboExpired, breakPowerOf } from '../src/battle/combo';
import { PARTY, COMBO, SKILLS } from '../config/battle';
import { ENEMIES } from '../config/enemies';

const BOSS = ENEMIES.ironGuard;

function battle() { return createBattle(PARTY, BOSS); }

describe('素质四连', () => {
  it('破防靠攻击累积：普攻+80、碎甲+120，满180触发', () => {
    const s = battle();
    addBreakPower(s, 0.8);
    expect(s.boss.comboState).toBe('none');
    expect(s.boss.accum.break).toBe(80);
    addBreakPower(s, 1.2);
    expect(s.boss.comboState).toBe('break');
    expect(s.boss.accum.break).toBe(0);
    expect(s.boss.comboUntil).toBe(COMBO.breakDuration);
  });

  it('破防仅在未破防时累积，破防期间攻击不再累积', () => {
    const s = battle();
    addBreakPower(s, 1.2);
    addBreakPower(s, 1.8);
    expect(s.boss.comboState).toBe('break');
    addBreakPower(s, 1.8);
    expect(s.boss.accum.break).toBe(0);
  });

  it('倒地/挑飞/落地需对应标签且按顺序推进（P≥T立即触发）', () => {
    const s = battle();
    expect(tryComboAdvance(s, 'topple', 999)).toBe(false); // 未破防不能跳段
    addBreakPower(s, 1.8);
    expect(s.boss.comboState).toBe('break');
    expect(tryComboAdvance(s, 'topple', 80)).toBe(true);
    expect(s.boss.frozen).toBe(true);
    expect(tryComboAdvance(s, 'launch', 100)).toBe(true);
    expect(tryComboAdvance(s, 'smash', 120)).toBe(true);
    expect(s.boss.comboState).toBe('none');
    expect(s.boss.frozen).toBe(false);
    expect(s.comboPoints).toBe(1);
    expect(s.boss.immuneUntil).toBe(COMBO.immunityDuration);
    expect(s.boss.exhaustUntil).toBe(COMBO.exhaustDuration);
  });

  it('倒地窗口12t、挑飞8t：窗口内可衔接，过期回退', () => {
    const s = battle();
    addBreakPower(s, 1.8);
    tryComboAdvance(s, 'topple', 80);
    expect(s.boss.comboUntil).toBe(COMBO.toppleDuration);
    s.tick = 11;
    tryComboAdvance(s, 'launch', 100); // 倒地窗口内接上挑飞
    expect(s.boss.comboState).toBe('launch');
    expect(s.boss.comboUntil).toBe(11 + COMBO.launchDuration);
    s.tick = 11 + COMBO.launchDuration + 1;
    comboExpired(s);
    expect(s.boss.comboState).toBe('none');
    expect(s.boss.frozen).toBe(false);
  });

  it('破防减防30%；倒地受伤+20%；挑飞+50%乘算', () => {
    const s = battle();
    addBreakPower(s, 1.8);
    expect(bossEffectiveDef(s)).toBeCloseTo(120 * 0.7, 5);
    tryComboAdvance(s, 'topple', 80);
    expect(bossDamageTakenMul(s)).toBeCloseTo(1.2, 5);
    tryComboAdvance(s, 'launch', 100);
    expect(bossDamageTakenMul(s)).toBeCloseTo(1.2 * 1.5, 5);
  });

  it('免疫期：破防值韧性+50%（270），只能推到破防，段位技能封锁', () => {
    const s = battle();
    s.boss.immuneUntil = 100;
    s.tick = 10;
    addBreakPower(s, 1.8); // 180 < 270
    expect(s.boss.comboState).toBe('none');
    addBreakPower(s, 1.2); // 300 ≥ 270
    expect(s.boss.comboState).toBe('break');
    expect(tryComboAdvance(s, 'topple', 999)).toBe(false);
  });

  it('破防值=威力×100；配置中不存在破防标签技能', () => {
    expect(breakPowerOf(0.8)).toBe(80);
    expect(breakPowerOf(1.8)).toBe(180);
    for (const sk of Object.values(SKILLS)) expect(sk.tag).not.toBe('break');
    for (const p of Object.values(PARTY)) expect(p.entry.tag).not.toBe('break');
  });

  it('重甲型Boss：破防门槛180，倒地韧性低80', () => {
    const s = battle();
    expect(s.boss.cfg.toughness.break).toBe(180);
    expect(s.boss.cfg.toughness.topple).toBe(80);
  });
});
