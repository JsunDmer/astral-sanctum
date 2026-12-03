/**
 * 爬塔层表与难度曲线（设计文档6.1/6.2的10层vertical slice）。
 * 层配置只引用敌种id：扩层=改数据，不改代码。
 */
import type { BossConfig } from '../src/battle/types';
import { ENEMIES } from './enemies';

export interface FloorDef { enemyId: string; elite?: boolean }

export const TOWER: FloorDef[] = [
  { enemyId: 'skeleton' },              // 1 教学：完整四连
  { enemyId: 'stoneGuard' },            // 2 重甲型：破防慢、倒地快
  { enemyId: 'gargoyle' },              // 3 飞行型：挑飞免疫
  { enemyId: 'wraith' },                // 4 灵体型：无法连携，输出硬拼
  { enemyId: 'colossus', elite: true }, // 5 精英巨躯：倒地免疫短路径
  { enemyId: 'skeleton' },
  { enemyId: 'stoneGuard', elite: true },
  { enemyId: 'gargoyle' },
  { enemyId: 'skeleton', elite: true }, // 9 精英杂兵：进Boss前的补给战
  { enemyId: 'ironGuard', elite: true },// 10 塔顶：重甲Boss
];
export const TOWER_TOTAL = TOWER.length;

/** 战后结算：存活者休整回复；阵亡者以30%HP复活（demo容错，正式版走招募/复活道具） */
export const POST_BATTLE_HEAL = 0.12;
export const REVIVE_HP_PCT = 0.30;

/** 难度曲线（设计文档6.2）：HP×(1+0.18n)、攻×(1+0.08n)、防/魔防×(1+0.06n)、SPD×min(1.6,1+0.015n)、韧性×(1+0.05n)；精英额外HP×1.5、攻击×1.15 */
export function scaleEnemy(cfg: BossConfig, floor: number, elite = false): BossConfig {
  const n = Math.max(1, floor);
  const hpMul = (1 + 0.18 * n) * (elite ? 1.5 : 1);
  const atkMul = (1 + 0.08 * n) * (elite ? 1.15 : 1);
  const toughMul = 1 + 0.05 * n;
  const t = cfg.toughness;
  return {
    ...cfg,
    name: elite ? `精英·${cfg.name}` : cfg.name,
    hp: Math.round(cfg.hp * hpMul),
    atk: Math.round(cfg.atk * atkMul),
    def: Math.round(cfg.def * (1 + 0.06 * n)),
    res: Math.round(cfg.res * (1 + 0.06 * n)),
    spd: Math.round(cfg.spd * Math.min(1.6, 1 + 0.015 * n)),
    toughness: {
      break: Math.round(t.break * toughMul),
      topple: Math.round(t.topple * toughMul),
      launch: Math.round(t.launch * toughMul),
      smash: Math.round(t.smash * toughMul),
    },
  };
}

export function floorEnemy(floor: number): BossConfig {
  const def = TOWER[Math.min(Math.max(1, floor), TOWER_TOTAL) - 1];
  return scaleEnemy(ENEMIES[def.enemyId], floor, def.elite ?? false);
}
