import { describe, it, expect } from 'vitest';
import { ENEMIES } from '../config/enemies';
import { TOWER, TOWER_TOTAL, floorEnemy, scaleEnemy } from '../config/tower';
import { RELICS, modsOf, rollRewards } from '../config/relics';

describe('爬塔难度曲线', () => {
  it('按文档6.2公式缩放：HP×(1+0.18n)、攻×(1+0.08n)、防×(1+0.06n)、韧性×(1+0.05n)', () => {
    const base = ENEMIES.skeleton;
    const e1 = scaleEnemy(base, 1);
    expect(e1.hp).toBe(Math.round(base.hp * 1.18));
    expect(e1.atk).toBe(Math.round(base.atk * 1.08));
    expect(e1.def).toBe(Math.round(base.def * 1.06));
    expect(e1.toughness.break).toBe(Math.round(base.toughness.break * 1.05));
    const e10 = scaleEnemy(base, 10);
    expect(e10.hp).toBe(Math.round(base.hp * 2.8));
  });

  it('精英额外HP×1.5；SPD封顶1.75倍；11层起曲线放缓', () => {
    const elite = scaleEnemy(ENEMIES.ironGuard, 10, true);
    expect(elite.hp).toBe(Math.round(8000 * 2.8 * 1.5));
    expect(elite.name).toContain('精英');
    const deep = scaleEnemy(ENEMIES.skeleton, 100);
    expect(deep.spd).toBe(Math.round(105 * 1.75));
    const e20 = scaleEnemy(ENEMIES.skeleton, 20);
    expect(e20.hp).toBe(Math.round(ENEMIES.skeleton.hp * 3.8));
  });

  it('层表：20层，首层普通怪、塔顶为深渊之主，引用敌种全部存在', () => {
    expect(TOWER_TOTAL).toBe(20);
    for (const f of TOWER) expect(ENEMIES[f.enemyId]).toBeDefined();
    expect(TOWER[0].elite).toBeFalsy();
    expect(TOWER[TOWER_TOTAL - 1].enemyId).toBe('abyssLord');
    expect(floorEnemy(1).name).toBe('骷髅战士');
    expect(floorEnemy(10).name).toContain('铁壁守卫');
    expect(floorEnemy(20).name).toBe('深渊之主');
  });

  it('层号越界时钳制在首/末层', () => {
    expect(floorEnemy(0).name).toBe(floorEnemy(1).name);
    expect(floorEnemy(99).name).toBe(floorEnemy(TOWER_TOTAL).name);
  });
});

describe('遗物系统', () => {
  it('modsOf同字段加法叠加，未知道具忽略', () => {
    const mods = modsOf(['warCharm', 'warCharm', 'unknown']);
    expect(mods.atkPct).toBeCloseTo(0.2);
    expect(mods.hpPct).toBe(0);
  });

  it('14件遗物：前10件各挂一个互不重复的修正字段（覆盖全部BattleMods），扩展件为字段组合', () => {
    const fields = new Set<string>();
    RELICS.slice(0, 10).forEach(r => {
      for (const k of Object.keys(r.apply)) {
        expect(fields.has(k), `字段重复: ${k}`).toBe(false);
        fields.add(k);
      }
    });
    expect(fields.size).toBe(10);
    expect(RELICS).toHaveLength(14);
    for (const r of RELICS) {
      for (const k of Object.keys(r.apply)) expect(fields.has(k), `未知字段: ${k}`).toBe(true);
    }
  });

  it('三选一：不包含已拥有遗物、返回3张不重复', () => {
    const rewards = rollRewards(['warCharm', 'stoneHeart'], () => 0.42);
    expect(rewards).toHaveLength(3);
    const ids = rewards.map(r => r.id);
    expect(new Set(ids).size).toBe(3);
    expect(ids).not.toContain('warCharm');
    expect(ids).not.toContain('stoneHeart');
  });
});
