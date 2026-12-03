/**
 * 爬塔Run状态机：层间HP携带、遗物累积、胜败结算。
 * 纯逻辑模块（无DOM），UI只读RunState并调用这里的转换。
 */
import { PARTY } from '../../config/battle';
import { POST_BATTLE_HEAL, REVIVE_HP_PCT, TOWER_TOTAL, floorEnemy } from '../../config/tower';
import { modsOf, rollRewards, type RelicDef } from '../../config/relics';
import { createBattle } from '../battle/state';
import type { BattleState } from '../battle/types';

export interface RunState {
  floor: number;               // 当前层（1-based）
  hp: Record<string, number>;  // 我方跨层HP（unitId → HP）
  relics: string[];
  phase: 'battle' | 'reward' | 'won' | 'lost';
}

export function newRun(): RunState {
  return { floor: 1, hp: {}, relics: [], phase: 'battle' };
}

/** 用当前层敌种+遗物修正+跨层HP生成战斗 */
export function battleOf(run: RunState): BattleState {
  return createBattle(PARTY, floorEnemy(run.floor), { mods: modsOf(run.relics), carryHp: run.hp });
}

/** 战斗结算：胜→携带HP并进入奖励/登顶；负→本轮结束 */
export function settleBattle(run: RunState, s: BattleState): void {
  if (s.result === 'win') {
    run.hp = {};
    for (const u of s.units) {
      const hp = u.alive
        ? Math.min(u.maxHp, u.hp + u.maxHp * POST_BATTLE_HEAL)
        : u.maxHp * REVIVE_HP_PCT;
      run.hp[u.cfg.id] = Math.round(Math.max(1, hp));
    }
    run.phase = run.floor >= TOWER_TOTAL ? 'won' : 'reward';
  } else if (s.result === 'lose') {
    run.phase = 'lost';
  }
}

export function currentRewards(run: RunState, rng?: () => number): RelicDef[] {
  return rollRewards(run.relics, rng);
}

/** 三选一确定后：记录遗物并进入下一层 */
export function advanceFloor(run: RunState, relicId: string): void {
  run.relics.push(relicId);
  run.floor += 1;
  run.phase = 'battle';
}
