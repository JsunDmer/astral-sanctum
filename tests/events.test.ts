import { describe, it, expect } from 'vitest';
import { createBattle, unitById } from '../src/battle/state';
import { playerAttack, doSwitch } from '../src/battle/actions';
import { bossTurn } from '../src/battle/engine';
import { diffEvents } from '../src/ui/events';
import { PARTY, RULES } from '../config/battle';
import { ENEMIES } from '../config/enemies';

const BOSS = ENEMIES.ironGuard;
function battle() {
  const s = createBattle(PARTY, BOSS);
  s.activeUnitId = 'swordsman';
  unitById(s, 'swordsman').gauge = RULES.gaugeMax;
  return s;
}
function clone<T>(x: T): T { return JSON.parse(JSON.stringify(x)); }

describe('战斗事件推导', () => {
  it('首帧不产生事件', () => {
    expect(diffEvents(null, battle())).toEqual([]);
  });

  it('玩家攻击：出手事件+Boss伤害飘字', () => {
    const s = battle();
    const prev = clone(s);
    playerAttack(s, 'swordsman', 'armorBreak');
    const ev = diffEvents(prev, s);
    expect(ev).toContainEqual({ kind: 'attack', unitId: 'swordsman' });
    const dmg = ev.find(e => e.kind === 'damage' && e.targetId === 'boss');
    expect(dmg).toBeDefined();
  });

  it('四连完成产生smash事件', () => {
    const s = battle();
    s.boss.comboState = 'launch'; s.boss.comboUntil = 999;
    s.boss.accum.smash = 0;
    s.activeUnitId = 'guard';
    unitById(s, 'guard').front = true;
    const prev = clone(s);
    playerAttack(s, 'guard', 'shieldBash'); // smash 130>=120
    const ev = diffEvents(prev, s);
    expect(ev.some(e => e.kind === 'smash')).toBe(true);
  });

  it('切换产生switch事件与入场attack', () => {
    const s = battle();
    s.activeUnitId = 'lancer';
    unitById(s, 'lancer').gauge = RULES.gaugeMax;
    const prev = clone(s);
    doSwitch(s, 'lancer');
    const ev = diffEvents(prev, s);
    expect(ev).toContainEqual({ kind: 'switch', outId: 'lancer', inId: 'mage' });
  });

  it('Boss出手与玩家受伤事件', () => {
    const s = battle();
    s.boss.gauge = RULES.gaugeMax;
    s.boss.nextSkillIdx = 1; // 横扫全体
    const prev = clone(s);
    bossTurn(s);
    const ev = diffEvents(prev, s);
    expect(ev.some(e => e.kind === 'bossAttack')).toBe(true);
    expect(ev.filter(e => e.kind === 'damage' && e.targetId !== 'boss').length).toBe(3);
  });

  it('单位死亡产生death事件', () => {
    const s = battle();
    const f = unitById(s, 'fighter');
    f.hp = 1;
    s.boss.gauge = RULES.gaugeMax;
    s.boss.nextSkillIdx = 0;
    const prev = clone(s);
    bossTurn(s);
    const ev = diffEvents(prev, s);
    expect(ev.some(e => e.kind === 'death' && e.unitId === 'fighter')).toBe(true);
  });

  it('治疗产生heal事件', () => {
    const s = battle();
    unitById(s, 'fighter').hp = 500;
    s.activeUnitId = 'healer';
    unitById(s, 'healer').front = true;
    unitById(s, 'healer').gauge = RULES.gaugeMax;
    const prev = clone(s);
    playerAttack(s, 'healer', 'blessing');
    const ev = diffEvents(prev, s);
    expect(ev.some(e => e.kind === 'heal' && e.targetId === 'fighter')).toBe(true);
  });
});