import { describe, it, expect } from 'vitest';
import { createBattle } from '../src/battle/state';
import { advanceToNextActor, applyTicks, ticksToReady } from '../src/battle/atb';
import { RULES, PARTY } from '../config/battle';
import { ENEMIES } from '../config/enemies';

const BOSS = ENEMIES.ironGuard;

/** 特性「战术指挥」会提升全队速度，纯速率断言用无特性阵容 */
const PLAIN = Object.fromEntries(
  Object.entries(PARTY).map(([k, v]) => [k, { ...v, traits: [] as string[] }]),
);

describe('ATB时间轴', () => {
  it('速度最快且初始槽最高的剑士最先行动', () => {
    const s = createBattle(PARTY, BOSS);
    const actor = advanceToNextActor(s);
    expect(actor).toBe('swordsman');
    expect(s.units.find(u => u.cfg.id === 'swordsman')!.gauge).toBe(RULES.gaugeMax);
  });

  it('后备以60%速度累积行动槽', () => {
    const s = createBattle(PLAIN, BOSS);
    const mage = s.units.find(u => u.cfg.id === 'mage')!;
    const g0 = mage.gauge;
    applyTicks(s, 10);
    expect(mage.gauge - g0).toBeCloseTo(85 * 0.6 * 10, 5);
  });

  it('Boss冻结期间槽值不增长', () => {
    const s = createBattle(PARTY, BOSS);
    s.boss.frozen = true;
    const g0 = s.boss.gauge;
    applyTicks(s, 10);
    expect(s.boss.gauge).toBe(g0);
    expect(ticksToReady(s, BOSS.id)).toBe(Infinity);
  });

  it('迟滞为负的技能使下次行动更晚', () => {
    const s = createBattle(PARTY, BOSS);
    const lancer = s.units.find(u => u.cfg.id === 'lancer')!;
    lancer.gauge = -200; // 重技能后的迟滞
    const normal = createBattle(PARTY, BOSS);
    const lancer0 = normal.units.find(u => u.cfg.id === 'lancer')!;
    lancer0.gauge = 0;
    expect(ticksToReady(s, 'lancer')).toBeGreaterThan(ticksToReady(normal, 'lancer'));
  });

  it('600tick后每100tick触发一次狂暴加速', () => {
    const s = createBattle(PARTY, BOSS);
    applyTicks(s, 600);
    expect(s.boss.spdMul).toBe(1);
    applyTicks(s, 100);
    expect(s.boss.spdMul).toBeCloseTo(1.1, 5);
    applyTicks(s, 100);
    expect(s.boss.spdMul).toBeCloseTo(1.2, 5);
  });

  it('死亡单位不再获得行动权', () => {
    const s = createBattle(PARTY, BOSS);
    s.units.find(u => u.cfg.id === 'swordsman')!.alive = false;
    const actor = advanceToNextActor(s);
    expect(actor).not.toBe('swordsman');
  });
});