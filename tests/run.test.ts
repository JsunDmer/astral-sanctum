import { describe, it, expect } from 'vitest';
import { newRun, battleOf, settleBattle, currentRewards, advanceFloor } from '../src/run/run';
import { stepBattle, autoPlayerAction } from '../src/battle/engine';
import { unitById } from '../src/battle/state';
import { tryComboAdvance } from '../src/battle/combo';
import { TOWER_TOTAL, POST_BATTLE_HEAL, REVIVE_HP_PCT } from '../config/tower';
import { PARTY } from '../config/battle';

describe('爬塔Run流程', () => {
  it('新Run从第1层开始，满状态进入战斗', () => {
    const run = newRun();
    expect(run.floor).toBe(1);
    expect(run.phase).toBe('battle');
    const s = battleOf(run);
    expect(s.boss.cfg.name).toBe('骷髅战士');
    expect(s.units.every(u => u.hp === u.maxHp)).toBe(true);
  });

  it('胜利结算：存活HP携带+休整，阵亡者30%复活，进入奖励阶段', () => {
    const run = newRun();
    const s = battleOf(run);
    unitById(s, 'fighter').hp = 100;
    unitById(s, 'healer').alive = false;
    unitById(s, 'healer').hp = 0;
    s.result = 'win';
    settleBattle(run, s);
    expect(run.phase).toBe('reward');
    expect(run.hp.fighter).toBe(Math.round(100 + 1400 * POST_BATTLE_HEAL));
    expect(run.hp.healer).toBe(Math.round(1200 * REVIVE_HP_PCT));
  });

  it('领取遗物后进入下一层且修正生效，全局配置不被污染', () => {
    const run = newRun();
    const s = battleOf(run);
    s.result = 'win';
    settleBattle(run, s);
    advanceFloor(run, 'guardCloak'); // 全队最大HP+15%
    expect(run.floor).toBe(2);
    expect(run.phase).toBe('battle');
    const s2 = battleOf(run);
    expect(unitById(s2, 'swordsman').maxHp).toBe(Math.round(1600 * 1.15));
    expect(PARTY.swordsman.hp).toBe(1600); // 共享配置未被修改
  });

  it('连携核心遗物：倒地窗口12→16t', () => {
    const run = newRun();
    run.relics.push('chainCore');
    const s = battleOf(run);
    s.boss.comboState = 'break'; s.boss.comboUntil = 999;
    tryComboAdvance(s, 'topple', 999);
    expect(s.boss.comboState).toBe('topple');
    expect(s.boss.comboUntil - s.tick).toBe(16);
  });

  it('塔顶胜利=登顶；失败=本轮结束', () => {
    const run = newRun();
    run.floor = TOWER_TOTAL;
    const s = battleOf(run);
    s.result = 'win';
    settleBattle(run, s);
    expect(run.phase).toBe('won');

    const run2 = newRun();
    const s2 = battleOf(run2);
    s2.result = 'lose';
    settleBattle(run2, s2);
    expect(run2.phase).toBe('lost');
  });

  it('全自动整轮：战斗→奖励→下一层流程闭环，必在有限步内终结', () => {
    for (let i = 0; i < 8; i++) {
      const run = newRun();
      let guard = 0;
      while ((run.phase === 'battle' || run.phase === 'reward') && guard++ < 100) {
        if (run.phase === 'battle') {
          const s = battleOf(run);
          let g2 = 0;
          while (s.result === 'ongoing' && g2++ < 20000) {
            stepBattle(s);
            if (s.activeUnitId) autoPlayerAction(s, s.activeUnitId);
          }
          expect(s.result).not.toBe('ongoing');
          settleBattle(run, s);
        } else {
          const choices = currentRewards(run);
          expect(choices.length).toBeGreaterThan(0);
          advanceFloor(run, choices[0].id);
        }
      }
      expect(['won', 'lost']).toContain(run.phase);
    }
  });
});
