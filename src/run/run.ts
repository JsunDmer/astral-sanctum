/**
 * 爬塔Run状态机：路径节点选择（战斗/精英/休整/宝箱/塔顶）、层间HP携带、遗物累积、胜败结算。
 * 纯逻辑模块（无DOM），UI只读RunState并调用这里的转换。
 */
import { PARTY } from '../../config/battle';
import { ENEMIES } from '../../config/enemies';
import { POST_BATTLE_HEAL, REVIVE_HP_PCT, TOWER, TOWER_TOTAL, floorEnemy, scaleEnemy } from '../../config/tower';
import { RELICS, modsOf, rollRewards, type RelicDef } from '../../config/relics';
import { createBattle } from '../battle/state';
import { GOLD_REWARD, itemById } from '../../config/items';
import { NO_MODS, type BattleMods, type BattleState, type BossConfig, type CharacterConfig } from '../battle/types';
import { xpForBattle } from '../meta/level';

export type NodeKind = 'fight' | 'elite' | 'rest' | 'treasure' | 'shop' | 'boss';

export interface RunState {
  floor: number;               // 当前层（1-based）
  hp: Record<string, number>;  // 我方跨层HP（unitId → HP；战斗初次使用为空=满状态）
  maxHp: Record<string, number>; // 上次战斗后的最大HP（休整按此回复）
  relics: string[];
  phase: 'map' | 'battle' | 'reward' | 'shop' | 'won' | 'lost';
  nodes: NodeKind[];           // 当前层可选路径（phase==='map'时有效）
  node: NodeKind | null;       // 本层已选节点（结算判断精英奖励）
  party: Record<string, CharacterConfig>;
  extraMods: Partial<BattleMods>; // 局外加成（星级等），与遗物修正相加
  stats: { fights: number; eliteWins: number };
  xp: number;                  // 本轮战斗累计经验（结束入档时发给每名英雄）
  gold: number;                // 局内金币（商店消费，Run结束不保留）
  items: Record<string, number>; // 局内道具（战斗中使用）
  shopBought: string[];        // 本次商店已购（每次进店重置，各限购1）
}

export interface RunOptions {
  party?: Record<string, CharacterConfig>;
  extraMods?: Partial<BattleMods>;
  rng?: () => number;
}

export function newRun(opts: RunOptions = {}): RunState {
  const rng = opts.rng ?? Math.random;
  return {
    floor: 1, hp: {}, maxHp: {}, relics: [], phase: 'map',
    nodes: rollNodes(1, rng), node: null,
    party: opts.party ?? PARTY, extraMods: opts.extraMods ?? {},
    stats: { fights: 0, eliteWins: 0 }, xp: 0,
    gold: 0, items: {}, shopBought: [],
  };
}

/**
 * 每层前路：第1层固定战斗教学，末层固定塔顶决战；
 * 其余层为「战斗 + 随机支路」双选（层表本身是精英层的，不再出精英支路）。
 */
export function rollNodes(floor: number, rng: () => number = Math.random): NodeKind[] {
  if (floor >= TOWER_TOTAL) return ['boss'];
  if (floor <= 1) return ['fight'];
  const alts: NodeKind[] = ['rest', 'treasure', 'shop'];
  if (!TOWER[floor - 1].elite) alts.push('elite');
  return ['fight', alts[Math.floor(rng() * alts.length)]];
}

/** 当前层敌人：精英支路强制精英缩放（层表精英层只出普通战斗，避免双重精英） */
export function enemyOf(run: RunState): BossConfig {
  const def = TOWER[Math.min(Math.max(1, run.floor), TOWER_TOTAL) - 1];
  if (run.node === 'elite') return scaleEnemy(ENEMIES[def.enemyId], run.floor, true);
  return floorEnemy(run.floor);
}

function mergeMods(base: BattleMods, extras: Partial<BattleMods>): BattleMods {
  const mods: BattleMods = { ...NO_MODS };
  const acc = mods as unknown as Record<string, number>;
  for (const src of [base, extras]) {
    for (const [k, v] of Object.entries(src)) acc[k] += v as number;
  }
  return mods;
}

/** 用当前层敌种+遗物/星级修正+跨层HP生成战斗 */
export function battleOf(run: RunState): BattleState {
  return createBattle(run.party, enemyOf(run), {
    mods: mergeMods(modsOf(run.relics), run.extraMods),
    carryHp: run.hp,
    items: run.items, // 共享引用：战斗内使用道具直接扣除
  });
}

export interface NodeOutcome { message: string; relicId?: string; battle: boolean; shop?: boolean }

/**
 * 选择本层路径。战斗类节点只切到battle阶段（UI创建战斗）；
 * 休整/宝箱立即结算并推进到下一层地图。
 */
export function chooseNode(run: RunState, kind: NodeKind, rng: () => number = Math.random): NodeOutcome | null {
  if (run.phase !== 'map' || !run.nodes.includes(kind)) return null;
  run.node = kind;
  if (kind === 'fight' || kind === 'elite' || kind === 'boss') {
    run.phase = 'battle';
    return { message: '', battle: true };
  }
  if (kind === 'shop') {
    run.shopBought = [];
    run.phase = 'shop';
    return { message: '', battle: false, shop: true };
  }
  if (kind === 'rest') {
    healAll(run, 0.25);
    advanceFloorInternal(run, rng);
    return { message: '篝火旁休整，全员回复了 25% HP', battle: false };
  }
  const pool = RELICS.filter(r => !run.relics.includes(r.id));
  if (pool.length > 0) {
    const relic = pool[Math.floor(rng() * pool.length)];
    run.relics.push(relic.id);
    advanceFloorInternal(run, rng);
    return { message: `拾得遗物「${relic.name}」`, relicId: relic.id, battle: false };
  }
  healAll(run, 0.2);
  advanceFloorInternal(run, rng);
  return { message: '遗物已集齐，宝箱转化为全员 20% HP 回复', battle: false };
}

function healAll(run: RunState, pct: number): void {
  for (const [id, max] of Object.entries(run.maxHp)) {
    const cur = run.hp[id] ?? max;
    run.hp[id] = Math.round(Math.min(max, cur + max * pct));
  }
}

/** 战斗结算：胜→携带HP并进入奖励/登顶；负→本轮结束。两者都累计经验 */
export function settleBattle(run: RunState, s: BattleState): void {
  if (s.result === 'win') {
    run.hp = {};
    run.maxHp = {};
    for (const u of s.units) {
      run.maxHp[u.cfg.id] = u.maxHp;
      const hp = u.alive
        ? Math.min(u.maxHp, u.hp + u.maxHp * POST_BATTLE_HEAL)
        : u.maxHp * REVIVE_HP_PCT;
      run.hp[u.cfg.id] = Math.round(Math.max(1, hp));
    }
    run.stats.fights += 1;
    if (run.node === 'elite' || run.node === 'boss') run.stats.eliteWins += 1;
    run.xp += xpForBattle(run.floor, true);
    run.gold += run.node === 'elite' || run.node === 'boss' ? GOLD_REWARD.elite : GOLD_REWARD.fight;
    run.phase = run.floor >= TOWER_TOTAL ? 'won' : 'reward';
  } else if (s.result === 'lose') {
    run.xp += xpForBattle(run.floor, false);
    run.phase = 'lost';
  }
}

/** 精英战4选1，普通战3选1；遗物已集齐时返回空数组（调用方走 skipReward） */
export function currentRewards(run: RunState, rng?: () => number): RelicDef[] {
  return rollRewards(run.relics, rng, run.node === 'elite' ? 4 : 3);
}

/** 遗物已集齐时的兜底：全队回复20%HP并直接推进（不获得遗物） */
export function skipReward(run: RunState, rng: () => number = Math.random): void {
  healAll(run, 0.2);
  advanceFloorInternal(run, rng);
}

/** 商店购买（每次进店各限购1件）；返回是否成功 */
export function buyItem(run: RunState, itemId: string): boolean {
  if (run.phase !== 'shop') return false;
  const def = itemById(itemId);
  if (!def || run.shopBought.includes(itemId)) return false;
  if (run.gold < def.cost) return false;
  run.gold -= def.cost;
  run.items[itemId] = (run.items[itemId] ?? 0) + 1;
  run.shopBought.push(itemId);
  return true;
}

/** 离开商店：推进到下一层 */
export function leaveShop(run: RunState, rng: () => number = Math.random): void {
  if (run.phase !== 'shop') return;
  advanceFloorInternal(run, rng);
}

export function advanceFloor(run: RunState, relicId: string, rng: () => number = Math.random): void {
  run.relics.push(relicId);
  advanceFloorInternal(run, rng);
}

function advanceFloorInternal(run: RunState, rng: () => number): void {
  run.floor += 1;
  run.node = null;
  run.nodes = rollNodes(run.floor, rng);
  run.phase = 'map';
}
