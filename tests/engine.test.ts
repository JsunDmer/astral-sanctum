import { describe, it, expect } from 'vitest';
import { createBattle, unitById } from '../src/battle/state';
import { bossTurn, stepBattle, autoPlayerAction } from '../src/battle/engine';
import { PARTY, RULES } from '../config/battle';
import { ENEMIES } from '../config/enemies';

const BOSS = ENEMIES.ironGuard;
function battle() { return createBattle(PARTY, BOSS); }

describe('Boss回合', () => {
  it('单体劈砍按公式伤害目标，行动后槽值归零', () => {
    const s = battle();
    const target = unitById(s, 'fighter');
    target.hp = 700; // 单体AI瞄准HP比例最低的前卫
    const before = target.hp;
    s.boss.nextSkillIdx = 0; // 普通劈砍 power1.0
    bossTurn(s);
    // atk150 × 1.0 × 100/(100+def20) = 125
    expect(before - target.hp).toBeCloseTo(150 * (100 / 120), 5);
    expect(s.boss.gauge).toBe(0);
  });

  it('横扫攻击所有前卫', () => {
    const s = battle();
    const fronts = s.units.filter(u => u.front);
    const befores = fronts.map(u => u.hp);
    s.boss.nextSkillIdx = 1; // 横扫 power0.6 全体
    bossTurn(s);
    fronts.forEach((u, i) => expect(u.hp).toBeLessThan(befores[i]));
    expect(s.boss.gauge).toBe(-200); // 横扫迟滞
  });

  it('回复架势清除破防并增防', () => {
    const s = battle();
    s.boss.comboState = 'break'; s.boss.comboUntil = 999;
    s.boss.nextSkillIdx = 2;
    bossTurn(s);
    expect(s.boss.comboState).toBe('none');
    expect(s.boss.defBuffUntil).toBeGreaterThan(0);
  });

  it('前卫全灭时后备强制顶上，全部死亡则判负', () => {
    const s = battle();
    for (const u of s.units) { u.alive = false; u.hp = 0; }
    // 留一个后备活着：应被强制换上前卫
    const guard = unitById(s, 'guard');
    guard.alive = true; guard.hp = 10; guard.front = true; // 横扫150×0.6×100/145≈62，必死 // 最后一个站着的前卫
    s.boss.nextSkillIdx = 1;
    bossTurn(s); // 横扫打死guard → 全灭
    expect(s.result).toBe('lose');
  });

  it('单位死亡后后备自动顶上（还有活人时不判负）', () => {
    const s = battle();
    const f = unitById(s, 'fighter');
    f.hp = 1; // 一刀死
    s.boss.nextSkillIdx = 0;
    // 让劈砍瞄准fighter：单体目标取当前HP最低的前卫
    bossTurn(s);
    expect(f.alive).toBe(false);
    const healer = unitById(s, 'healer');
    expect(healer.front).toBe(true); // slot1后备顶上
    expect(s.result).toBe('ongoing');
  });
});

describe('战斗推进', () => {
  it('stepBattle推进到玩家行动点并暂停等待指令', () => {
    const s = battle();
    stepBattle(s);
    expect(s.activeUnitId).toBe('swordsman');
  });

  it('autoPlayerAction能自动打完整场战斗并分出胜负', () => {
    const s = battle();
    let guard = 0;
    while (s.result === 'ongoing' && guard++ < 5000) {
      stepBattle(s);
      if (s.activeUnitId) autoPlayerAction(s, s.activeUnitId);
    }
    expect(['win', 'lose']).toContain(s.result);
    expect(guard).toBeLessThan(5000);
  });
});