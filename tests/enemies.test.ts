import { describe, it, expect } from 'vitest';
import { createBattle } from '../src/battle/state';
import { addBreakPower, tryComboAdvance, smashMulOf, nextAdvanceableStage, isStageImmune } from '../src/battle/combo';
import { autoPlayerAction, stepBattle } from '../src/battle/engine';
import { PARTY, COMBO } from '../config/battle';
import { ENEMIES } from '../config/enemies';
import type { BossConfig } from '../src/battle/types';

function battle(cfg: BossConfig) { return createBattle(PARTY, cfg); }

describe('敌种韧性剖面', () => {
  it('巨躯型：倒地免疫，破防后可直接挑飞（跳段），追击倍率2.0', () => {
    const s = battle(ENEMIES.colossus);
    s.boss.comboState = 'break'; s.boss.comboUntil = 999;
    expect(tryComboAdvance(s, 'topple', 999)).toBe(false);
    expect(s.boss.comboState).toBe('break');
    expect(tryComboAdvance(s, 'launch', 999)).toBe(true);
    expect(s.boss.comboState).toBe('launch');
    expect(smashMulOf(s)).toBe(2.0);
  });

  it('飞行型：挑飞免疫，倒地后直接落地，追击倍率2.2', () => {
    const s = battle(ENEMIES.gargoyle);
    s.boss.comboState = 'topple'; s.boss.comboUntil = 999;
    expect(tryComboAdvance(s, 'launch', 999)).toBe(false);
    expect(tryComboAdvance(s, 'smash', 130)).toBe(true);
    expect(s.boss.comboState).toBe('none');
    expect(s.comboPoints).toBe(1);
    expect(smashMulOf(s)).toBe(2.2);
  });

  it('灵体型：物理破防免疫，魔法/星辉攻击可双倍累积破防并开启完整四连', () => {
    const s = battle(ENEMIES.wraith);
    addBreakPower(s, 3.0, false);
    expect(s.boss.accum.break).toBe(0);
    expect(s.boss.comboState).toBe('none');
    expect(nextAdvanceableStage(s.boss)).toBe('break');
    // 魔法攻击 1.0 倍率 → 双倍破防 = 200 ≥ 180 → 立即破防！
    addBreakPower(s, 1.0, true);
    expect(s.boss.comboState).toBe('break');
    expect(tryComboAdvance(s, 'topple', 999)).toBe(true);
    expect(s.boss.comboState).toBe('topple');
  });

  it('关底 Boss 50% 血量触发二阶段觉醒（速度×1.25）', () => {
    const s = battle(ENEMIES.abyssLord);
    expect(s.boss.phase).toBe(1);
    s.boss.hp = Math.round(s.boss.maxHp * 0.45);
    // 走一次正常伤害判定（模拟战斗推进触发 checkResult）
    s.activeUnitId = 'swordsman';
    autoPlayerAction(s, 'swordsman');
    expect(s.boss.phase).toBe(2);
    expect(s.boss.spdMul).toBeGreaterThanOrEqual(1.25);
  });

  it('普通/重甲型：推进路线完整 break→topple→launch→smash', () => {
    const s = battle(ENEMIES.ironGuard);
    const b = s.boss;
    expect(nextAdvanceableStage(b)).toBe('break');
    b.comboState = 'break'; expect(nextAdvanceableStage(b)).toBe('topple');
    expect(isStageImmune(ENEMIES.ironGuard, 'topple')).toBe(false);
    b.comboState = 'topple'; expect(nextAdvanceableStage(b)).toBe('launch');
    b.comboState = 'launch'; expect(nextAdvanceableStage(b)).toBe('smash');
    expect(smashMulOf(s)).toBe(COMBO.smashMultiplier);
  });

  it('技能表完整：每个敌种至少有2个攻击技能，id全局唯一', () => {
    const ids = new Set<string>();
    for (const e of Object.values(ENEMIES)) {
      expect(e.skills.filter(k => k.target !== 'self').length).toBeGreaterThanOrEqual(2);
      for (const k of e.skills) {
        expect(ids.has(k.id)).toBe(false);
        ids.add(k.id);
      }
    }
  });

  it('全部敌种可由自动AI打完整场并分出胜负', () => {
    for (const key of Object.keys(ENEMIES)) {
      const s = battle(ENEMIES[key]);
      let guard = 0;
      while (s.result === 'ongoing' && guard++ < 8000) {
        stepBattle(s);
        if (s.activeUnitId) autoPlayerAction(s, s.activeUnitId);
      }
      expect(['win', 'lose'], `${key} 未分出胜负`).toContain(s.result);
    }
  });
});
