import { describe, it, expect } from 'vitest';
import { createBattle, unitById } from '../src/battle/state';
import { playerAttack, doSwitch, availableActions } from '../src/battle/actions';
import { PARTY, SKILLS, RULES, COMBO } from '../config/battle';
import { ENEMIES } from '../config/enemies';

const BOSS = ENEMIES.ironGuard;

/** 特性会改写伤害/速度，纯公式类断言用无特性阵容 */
const PLAIN = Object.fromEntries(
  Object.entries(PARTY).map(([k, v]) => [k, { ...v, traits: [] as string[] }]),
);

function battle() {
  const s = createBattle(PLAIN, BOSS);
  s.activeUnitId = 'swordsman';
  unitById(s, 'swordsman').gauge = RULES.gaugeMax;
  return s;
}

describe('玩家行动', () => {
  it('普攻后保留200槽值并清空行动权', () => {
    const s = battle();
    playerAttack(s, 'swordsman', null); // null=普攻
    expect(unitById(s, 'swordsman').gauge).toBe(RULES.basicRetainGauge);
    expect(s.activeUnitId).toBeNull();
    expect(s.boss.hp).toBeLessThan(8000);
  });

  it('普攻参与破防累积：+80', () => {
    const s = battle();
    playerAttack(s, 'swordsman', null);
    expect(s.boss.accum.break).toBe(80);
  });

  it('重技能迟滞-200，且进入冷却', () => {
    const s = battle();
    s.activeUnitId = 'fighter';
    playerAttack(s, 'fighter', 'legSweep');
    const f = unitById(s, 'fighter');
    expect(f.gauge).toBe(SKILLS.legSweep.delay);
    expect(f.cooldowns['legSweep']).toBe(SKILLS.legSweep.cdTicks);
  });

  it('物理伤害走防御公式：atk*power*100/(100+def)', () => {
    const s = battle();
    const before = s.boss.hp;
    playerAttack(s, 'swordsman', 'armorBreak'); // power1.2 atk150 def120
    const expected = 150 * 1.2 * (100 / (100 + 120));
    expect(before - s.boss.hp).toBeCloseTo(expected, 5);
  });

  it('对破防目标疾风斩+30%伤害', () => {
    const s = battle();
    s.boss.comboState = 'break';
    s.boss.comboUntil = 999;
    const before = s.boss.hp;
    playerAttack(s, 'swordsman', 'galeSlash');
    const def = 120 * 0.7; // 破防-30%
    const expected = 150 * 1.8 * 1.3 * (100 / (100 + def));
    expect(before - s.boss.hp).toBeCloseTo(expected, 5);
  });

  it('冷却中的技能不可选', () => {
    const s = battle();
    unitById(s, 'swordsman').cooldowns['ironWill'] = 10;
    const acts = availableActions(s, 'swordsman');
    expect(acts.some(a => a.type === 'skill' && a.skillId === 'ironWill')).toBe(false);
    expect(acts.some(a => a.type === 'skill' && a.skillId === 'armorBreak')).toBe(true);
  });
});

describe('前后卫切换', () => {
  it('切换：前卫离场保留300，后备入场沿用自身槽值', () => {
    const s = battle();
    const mage = unitById(s, 'mage');
    mage.gauge = 850;
    s.activeUnitId = 'lancer';
    unitById(s, 'lancer').gauge = RULES.gaugeMax;
    doSwitch(s, 'lancer');
    const lancer = unitById(s, 'lancer');
    expect(lancer.front).toBe(false);
    expect(lancer.gauge).toBe(RULES.switchRetainGauge);
    expect(mage.front).toBe(true);
    expect(mage.gauge).toBe(850);
  });

  it('入场技自动触发并推进段位：魔力箭推进倒地', () => {
    const s = battle();
    s.boss.comboState = 'break'; s.boss.comboUntil = 999;
    s.activeUnitId = 'lancer';
    doSwitch(s, 'lancer'); // 后备mage入场技=魔力箭(topple,90>80)
    expect(s.boss.comboState).toBe('topple');
    expect(s.boss.frozen).toBe(true);
  });

  it('后备满槽入场立即获得行动权（接力）', () => {
    const s = battle();
    unitById(s, 'mage').gauge = 1000;
    s.activeUnitId = 'lancer';
    doSwitch(s, 'lancer');
    expect(s.activeUnitId).toBe('mage');
  });

  it('槽位切换冷却期内不可再切', () => {
    const s = battle();
    s.activeUnitId = 'lancer';
    doSwitch(s, 'lancer');
    expect(s.slotSwitchReadyAt[2]).toBe(RULES.switchCooldown);
    s.activeUnitId = 'mage';
    const acts = availableActions(s, 'mage');
    expect(acts.some(a => a.type === 'switch')).toBe(false);
  });

  it('切换清除离场者的增益与减益（buff清空）', () => {
    const s = battle();
    const lancer = unitById(s, 'lancer');
    lancer.buffs.push({ atkPct: 0.4, defPct: 0, resPct: 0, until: 999, source: 'test' });
    s.activeUnitId = 'lancer';
    doSwitch(s, 'lancer');
    expect(unitById(s, 'lancer').buffs.length).toBe(0);
  });

  it('治疗师入场祝福回复全队HP', () => {
    const s = battle();
    const f = unitById(s, 'fighter');
    f.hp = 700;
    s.activeUnitId = 'fighter';
    doSwitch(s, 'fighter'); // healer入场，healPct 0.12
    expect(f.hp).toBeCloseTo(700 + 1400 * 0.12, 5);
  });
});