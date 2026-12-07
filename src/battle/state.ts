/**
 * 战斗状态初始化与查询。
 * 初始槽值 = SPD × 系数（前卫4、Boss3、后备0），与设计文档2.4.1一致。
 */
import { RULES } from '../../config/battle';
import { NO_MODS, type BattleMods, type BattleState, type BossConfig, type BossState, type CharacterConfig, type Unit } from './types';

export interface BattleInit {
  mods?: Partial<BattleMods>;
  carryHp?: Record<string, number>; // 爬塔跨层HP（unitId → 当前HP）
  items?: Record<string, number>;   // 战斗道具（与Run共享引用）
}

export function createBattle(
  party: Record<string, CharacterConfig>,
  bossCfg: BossConfig,
  init: BattleInit = {},
): BattleState {
  const mods: BattleMods = { ...NO_MODS, ...init.mods };
  // 克隆cfg再套遗物修正：PARTY是全局共享配置，绝不能原地改
  const units: Unit[] = Object.values(party).map(cfgRaw => {
    const cfg = { ...cfgRaw };
    if (mods.hpPct) cfg.hp = Math.round(cfg.hp * (1 + mods.hpPct));
    if (mods.atkPct) {
      cfg.atk = Math.round(cfg.atk * (1 + mods.atkPct));
      cfg.mag = Math.round(cfg.mag * (1 + mods.atkPct));
    }
    if (mods.spdPct) cfg.spd = Math.round(cfg.spd * (1 + mods.spdPct));
    const carried = init.carryHp?.[cfg.id];
    const hp = Math.max(1, Math.min(cfg.hp, carried ?? cfg.hp));
    return {
      cfg,
      hp, maxHp: cfg.hp,
      gauge: cfg.front ? cfg.spd * 4 : 0,
      front: cfg.front,
      alive: true,
      cooldowns: {},
      entryReadyAt: 0,
      buffs: [],
    };
  });
  const boss: BossState = {
    cfg: bossCfg,
    hp: bossCfg.hp, maxHp: bossCfg.hp,
    gauge: bossCfg.spd * 3,
    spdMul: 1,
    comboState: 'none', comboUntil: 0,
    accum: { break: 0, topple: 0, launch: 0, smash: 0 },
    immuneUntil: 0, exhaustUntil: 0, defBuffUntil: 0,
    nextSkillIdx: 0,
    frozen: false,
  };
  return {
    tick: 0, units, boss,
    activeUnitId: null,
    slotSwitchReadyAt: [0, 0, 0],
    comboPoints: 0,
    log: [{ tick: 0, text: `遭遇 ${bossCfg.name}！`, kind: 'system' }],
    result: 'ongoing',
    mods,
    items: init.items ?? {},
  };
}

export function unitById(s: BattleState, id: string): Unit {
  const u = s.units.find(x => x.cfg.id === id);
  if (!u) throw new Error(`未知单位: ${id}`);
  return u;
}

/** 某槽位的后备（与指定前卫成对的另一人） */
export function benchOf(s: BattleState, front: Unit): Unit | undefined {
  return s.units.find(u => u.cfg.slot === front.cfg.slot && u.cfg.id !== front.cfg.id);
}

export function fronts(s: BattleState): Unit[] {
  return s.units.filter(u => u.front);
}

export function addLog(s: BattleState, text: string, kind: 'player' | 'boss' | 'combo' | 'system'): void {
  s.log.push({ tick: Math.round(s.tick * 10) / 10, text, kind });
  if (s.log.length > 200) s.log.shift();
}

/** 有效防御/魔防：基础×(1+buff)，供伤害公式使用 */
export function effDef(u: Unit, tick: number): number {
  const pct = u.buffs.filter(b => b.until > tick).reduce((a, b) => a + b.defPct, 0);
  return u.cfg.def * (1 + pct);
}
export function effRes(u: Unit, tick: number): number {
  const pct = u.buffs.filter(b => b.until > tick).reduce((a, b) => a + b.resPct, 0);
  return u.cfg.res * (1 + pct);
}
export function effAtk(u: Unit, tick: number): number {
  const pct = u.buffs.filter(b => b.until > tick).reduce((a, b) => a + b.atkPct, 0);
  return u.cfg.atk * (1 + pct);
}

/** 胜负判定：Boss归零=胜；6人全灭=败（设计文档2.4.5） */
export function checkResult(s: BattleState): void {
  if (s.boss.hp <= 0) { s.result = 'win'; addLog(s, '胜利！Boss被击败', 'system'); return; }
  if (s.units.every(u => !u.alive)) { s.result = 'lose'; addLog(s, '全灭……挑战失败', 'system'); }
}