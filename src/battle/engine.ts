/**
 * 战斗主循环引擎：时间推进 → 行动权分配 → Boss AI → 胜负。
 * UI每帧调用stepBattle；玩家回合时引擎暂停（等待模式，设计文档2.1.1）。
 */
import { RULES } from '../../config/battle';
import type { BattleState, Unit } from './types';
import { addLog, benchOf, checkResult, effDef, fronts, unitById } from './state';
import { advanceToNextActor } from './atb';
import { clearBreak, comboExpired, nextAdvanceableStage } from './combo';
import { availableActions, doSwitch, playerAttack } from './actions';
import { traitSum } from './traits';

/**
 * 推进战斗直到下一个玩家行动点或战斗结束。
 * Boss获得行动权时立即执行Boss回合，然后继续推进。
 */
export function stepBattle(s: BattleState): void {
  let guard = 0;
  while (s.result === 'ongoing' && s.activeUnitId === null && guard++ < 1000) {
    stepOnce(s);
  }
}

/**
 * 单步推进到下一个行动事件（玩家行动点 / 执行一次 Boss 回合 / 战斗结束）。
 * 供前端演出队列在玩家攻击与 Boss 反击之间插入动画停顿与招式播报。
 */
export function stepOnce(s: BattleState): 'boss' | 'player' | 'end' {
  if (s.result !== 'ongoing') return 'end';
  if (s.activeUnitId !== null) return 'player';
  const actor = advanceToNextActor(s);
  comboExpired(s);
  if (actor === s.boss.cfg.id) {
    bossTurn(s);
    return s.result === 'ongoing' ? 'boss' : 'end';
  }
  s.activeUnitId = actor;
  return 'player';
}

/** Boss回合：执行预告技能，然后轮换预告下一技能（设计文档2.4.3） */
export function bossTurn(s: BattleState): void {
  const b = s.boss;
  const skill = b.cfg.skills[b.nextSkillIdx] ?? b.cfg.skills[0];
  if (skill.target === 'self') {
    clearBreak(s);
    if (skill.selfDefBuff) b.defBuffUntil = s.tick + 20;
    addLog(s, `Boss使用「${skill.name}」`, 'boss');
  } else {
    const targets = skill.target === 'all'
      ? fronts(s).filter(u => u.alive)
      : [weakestFront(s)].filter((u): u is Unit => !!u);
    for (const t of targets) {
      // 特性：破釜沉舟（低血防御提升）/ 铁壁（最终减伤）
      const lowHpMul = t.hp / t.maxHp < 0.3 ? 1 + traitSum(t.cfg, 'lowHpDefBoost') : 1;
      const defense = effDef(t, s.tick) * lowHpMul;
      const takenMul = Math.max(0.1, 1 - s.mods.dmgTakenPct - traitSum(t.cfg, 'dmgTakenPct'));
      const phaseMul = b.phase === 2 ? 1.18 : 1;
      const dmg = b.cfg.atk * skill.power * phaseMul * (100 / (100 + defense)) * takenMul;
      t.hp = Math.max(0, t.hp - dmg);
      addLog(s, `Boss「${skill.name}」命中 ${t.cfg.name}，造成 ${Math.round(dmg)} 伤害`, 'boss');
      if (t.hp <= 0) killUnit(s, t);
    }
  }
  b.gauge = skill.delay;
  // 预告轮换：破防期间优先插入回复架势（玩家的风险点）
  b.nextSkillIdx = pickNextBossSkill(s);
  checkResult(s);
}

/** 单体目标取HP比例最低的前卫（demo简化AI，可预测便于玩家决策） */
export function weakestFront(s: BattleState): Unit | undefined {
  const alive = fronts(s).filter(u => u.alive);
  return alive.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
}

/** 预告策略：破防中→回复架势（若有）；否则在攻击技能间轮换（兼容2~3技能的敌种表） */
function pickNextBossSkill(s: BattleState): number {
  const skills = s.boss.cfg.skills;
  const recoverIdx = skills.findIndex(k => k.target === 'self');
  if (s.boss.comboState === 'break' && recoverIdx >= 0) return recoverIdx;
  const attacks = skills.map((k, i) => (k.target !== 'self' ? i : -1)).filter(i => i >= 0);
  if (attacks.length === 0) return 0;
  const at = attacks.indexOf(s.boss.nextSkillIdx);
  return attacks[(at + 1) % attacks.length];
}

/** 单位阵亡：同槽后备强制顶上；无后备可顶则槽位空缺（设计文档2.4.5） */
function killUnit(s: BattleState, u: Unit): void {
  u.alive = false;
  u.front = false;
  addLog(s, `${u.cfg.name} 倒下了！`, 'system');
  const bench = s.units.find(x => x.cfg.slot === u.cfg.slot && x.cfg.id !== u.cfg.id && x.alive);
  if (bench && !bench.front) {
    bench.front = true;
    addLog(s, `${bench.cfg.name} 顶上前来！`, 'system');
  }
  if (s.activeUnitId === u.cfg.id) s.activeUnitId = null;
}

/**
 * 自动行动（供测试/模拟与演示模式）：
 * 危急治疗 → 优先打能推进下一段位的技能 → 缺段位时切换出入场技补位 → 否则最高倍率技能。
 */
export function autoPlayerAction(s: BattleState, unitId: string): void {
  const acts = availableActions(s, unitId);
  const u = unitById(s, unitId);
  // 0) 危急治疗：自身低血用单体治疗，任前卫低血用全体治疗
  for (const a of acts) {
    if (a.type !== 'skill') continue;
    const k = SKILL_LOOKUP[a.skillId];
    if (k?.kind !== 'heal') continue;
    const need = k.healAll
      ? s.units.some(x => x.alive && x.front && x.hp / x.maxHp < 0.4)
      : u.hp / u.maxHp < 0.4;
    if (need) { playerAttack(s, unitId, a.skillId); return; }
  }
  const nextTag = nextAdvanceableStage(s.boss);
  // 1) 手里有能推进下一段的技能就直接用
  for (const a of acts) {
    if (a.type === 'skill') {
      const skill = SKILL_LOOKUP[a.skillId];
      if (skill && skill.tag === nextTag && skill.comboPower > 0) {
        playerAttack(s, unitId, a.skillId);
        return;
      }
    }
  }
  // 2) 后备入场技能补下一段
  const bench = benchOf(s, u);
  if (nextTag && bench && acts.some(a => a.type === 'switch') && bench.cfg.entry.tag === nextTag) {
    doSwitch(s, unitId);
    return;
  }
  // 3) 无段位可推：选可用技能里倍率最高的，否则普攻
  const skills = acts.filter(a => a.type === 'skill') as { type: 'skill'; skillId: string }[];
  const best = skills
    .map(a => SKILL_LOOKUP[a.skillId])
    .filter(k => k && k.power > 0)
    .sort((a, b) => b.power - a.power)[0];
  playerAttack(s, unitId, best ? best.id : null);
}

// 延迟导入避免循环依赖：actions→combo→state，engine在顶层引用SKILLS即可
import { SKILLS as SKILL_LOOKUP } from '../../config/battle';