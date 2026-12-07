import { describe, it, expect } from 'vitest';
import { createBattle, unitById } from '../src/battle/state';
import { playerAttack } from '../src/battle/actions';
import { bossTurn } from '../src/battle/engine';
import { gaugeRate } from '../src/battle/atb';
import { teamSpeedMul } from '../src/battle/traits';
import { PARTY, RULES } from '../config/battle';
import { TRAITS, traitCountRule } from '../config/traits';
import { ENEMIES } from '../config/enemies';
import { defaultSave } from '../src/meta/save';
import { pullHeroes } from '../src/meta/gacha';
import type { CharacterConfig } from '../src/battle/types';

const GUARD_BOSS = ENEMIES.ironGuard;
const COLOSSUS = ENEMIES.colossus;

function strip(party: Record<string, CharacterConfig>): Record<string, CharacterConfig> {
  return Object.fromEntries(Object.entries(party).map(([k, v]) => [k, { ...v, traits: [] as string[] }]));
}

describe('特性数据与稀有度规则', () => {
  it('六英雄特性id全部存在，且符合稀有度数量/档位约束', () => {
    for (const cfg of Object.values(PARTY)) {
      const rule = traitCountRule(cfg.rarity);
      expect(cfg.traits.length).toBeGreaterThanOrEqual(rule.min);
      expect(cfg.traits.length).toBeLessThanOrEqual(rule.max);
      for (const id of cfg.traits) expect(TRAITS[id], `未知特性: ${id}`).toBeDefined();
      if (rule.needLegend) {
        expect(cfg.traits.some(id => TRAITS[id].tier === 'legend')).toBe(true);
      }
      // 档位上界：N/R 只能为普通/稀有
      if (cfg.rarity === 'N') expect(cfg.traits.every(id => TRAITS[id].tier === 'normal')).toBe(true);
      if (cfg.rarity === 'R') expect(cfg.traits.every(id => TRAITS[id].tier === 'rare')).toBe(true);
    }
  });

  it('抽卡按稀有度加权：各档位的命中区间符合权重表', () => {
    const cases: [number, string][] = [
      [0.02, 'swordsman'], // SSR 5%
      [0.10, 'fighter'],   // R 40% 前半
      [0.30, 'lancer'],    // R 40% 后半
      [0.50, 'guard'],     // N 40%
      [0.90, 'healer'],    // SR 15% 前半
      [0.95, 'mage'],      // SR 15% 后半
    ];
    for (const [r, heroId] of cases) {
      const save = defaultSave();
      save.dust = 1000;
      const [res] = pullHeroes(save, 1, () => r)!;
      expect(res.heroId).toBe(heroId);
    }
  });
});

describe('特性战斗效果', () => {
  it('破甲专精：物理攻击无视15%防御（伤害比 220/202）', () => {
    const s1 = createBattle(PARTY, GUARD_BOSS);
    const s0 = createBattle(strip(PARTY), GUARD_BOSS);
    const d1 = damageOf(s1, 'swordsman', 'armorBreak');
    const d0 = damageOf(s0, 'swordsman', 'armorBreak');
    expect(d1 / d0).toBeCloseTo((100 + 120) / (100 + 120 * 0.85), 5);
  });

  it('背刺大师：对速度更慢的敌人伤害+30%（巨像85速 vs 格斗100速）', () => {
    const s1 = createBattle(PARTY, COLOSSUS);
    const s0 = createBattle(strip(PARTY), COLOSSUS);
    const d1 = damageOf(s1, 'fighter', null);
    const d0 = damageOf(s0, 'fighter', null);
    expect(d1 / d0).toBeCloseTo(1.3, 5);
  });

  it('弱点洞察：Boss残血(<30%)时伤害+40%', () => {
    const s1 = createBattle(PARTY, GUARD_BOSS);
    const s0 = createBattle(strip(PARTY), GUARD_BOSS);
    s1.boss.hp = s1.boss.maxHp * 0.2;
    s0.boss.hp = s0.boss.maxHp * 0.2;
    const d1 = damageOf(s1, 'lancer', null);
    const d0 = damageOf(s0, 'lancer', null);
    expect(d1 / d0).toBeCloseTo(1.4, 5);
  });

  it('元素精通：魔法伤害+20%', () => {
    const s1 = createBattle(PARTY, GUARD_BOSS);
    const s0 = createBattle(strip(PARTY), GUARD_BOSS);
    const d1 = damageOf(s1, 'mage', 'fireball');
    const d0 = damageOf(s0, 'mage', 'fireball');
    expect(d1 / d0).toBeCloseTo(1.2, 5);
  });

  it('生命汲取：造成伤害回复10%HP', () => {
    const s = createBattle(PARTY, GUARD_BOSS);
    const h = unitById(s, 'healer');
    h.hp = 500;
    const dealt = damageOf(s, 'healer', 'holyLight');
    expect(h.hp).toBeCloseTo(500 + dealt * 0.1, 5);
  });

  it('铁壁：受击伤害-10%（最终减伤）', () => {
    const mk = (traits: string[]) => {
      const party = { guard: { ...PARTY.guard, front: true, traits } };
      const s = createBattle(party, GUARD_BOSS);
      s.boss.gauge = 1000;
      s.boss.nextSkillIdx = 0; // 单体劈砍
      bossTurn(s);
      return unitById(s, 'guard').maxHp - unitById(s, 'guard').hp;
    };
    expect(mk(['ironWall']) / mk([])).toBeCloseTo(0.9, 5);
  });

  it('破釜沉舟：HP<30%时防御+50%，受击更少', () => {
    const mk = (traits: string[]) => {
      const party = { mage: { ...PARTY.mage, front: true, traits } };
      const s = createBattle(party, GUARD_BOSS);
      const m = unitById(s, 'mage');
      m.hp = m.maxHp * 0.2;
      m.buffs = [];
      s.boss.gauge = 1000;
      s.boss.nextSkillIdx = 0;
      bossTurn(s);
      return m.maxHp * 0.2 - unitById(s, 'mage').hp;
    };
    expect(mk(['lastStand']) / mk([])).toBeCloseTo((100 + 12) / (100 + 12 * 1.5), 5);
  });

  it('战术指挥：每存活友军+3%速度（上限15%），阵亡后降低', () => {
    const s = createBattle(PARTY, GUARD_BOSS);
    expect(teamSpeedMul(s)).toBeCloseTo(1.15, 5); // 6人 → 18% 封顶15%
    s.units.find(u => u.cfg.id === 'fighter')!.alive = false;
    s.units.find(u => u.cfg.id === 'lancer')!.alive = false;
    expect(teamSpeedMul(s)).toBeCloseTo(1.12, 5); // 4人 → 12%
    s.units.find(u => u.cfg.id === 'swordsman')!.alive = false; // 携带者阵亡，光环消失
    expect(teamSpeedMul(s)).toBeCloseTo(1, 5);
    const plain = createBattle(strip(PARTY), GUARD_BOSS);
    expect(gaugeRate(plain, 'mage')).toBeCloseTo(85 * 0.6, 5);
  });
});

/** 执行一次攻击并返回对Boss造成的伤害 */
function damageOf(s: ReturnType<typeof createBattle>, unitId: string, skillId: string | null): number {
  s.activeUnitId = unitId;
  unitById(s, unitId).gauge = RULES.gaugeMax;
  const before = s.boss.hp;
  playerAttack(s, unitId, skillId);
  return before - s.boss.hp;
}
