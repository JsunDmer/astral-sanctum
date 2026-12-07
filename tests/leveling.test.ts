import { describe, it, expect } from 'vitest';
import { addXp, heroLevel, leveledHero, xpForBattle, xpToNext, LEVEL_CAP } from '../src/meta/level';
import { defaultSave, loadSave, partyFromOrder, finishRun, heroProgress } from '../src/meta/save';
import { newRun, chooseNode, battleOf, settleBattle } from '../src/run/run';
import { PARTY } from '../config/battle';

describe('等级与成长', () => {
  it('经验曲线：升级需求递增，战斗经验随层数增长、失败打折', () => {
    expect(xpToNext(1)).toBe(200);
    expect(xpToNext(5)).toBe(360);
    expect(xpForBattle(10, true)).toBeGreaterThan(xpForBattle(1, true));
    expect(xpForBattle(3, false)).toBeLessThan(xpForBattle(3, true));
  });

  it('升级：rng=0 全判定成功，按成长率涨属性并存档', () => {
    const map = {};
    const ups = addXp(map, 'swordsman', 200, () => 0);
    expect(ups).toBe(1);
    const st = heroLevel(map, 'swordsman');
    expect(st.lv).toBe(2);
    expect(st.xp).toBe(0);
    expect(st.gain.atk).toBe(Math.max(1, Math.round(PARTY.swordsman.atk * 0.02)));
    expect(st.gain.hp).toBe(Math.max(1, Math.round(PARTY.swordsman.hp * 0.02)));
    expect(st.gain.spd).toBe(Math.max(1, Math.round(PARTY.swordsman.spd * 0.01)));
  });

  it('升级判定：rng=0.99 全部失败，只升等级不长属性', () => {
    const map = {};
    addXp(map, 'swordsman', 200, () => 0.99);
    const st = heroLevel(map, 'swordsman');
    expect(st.lv).toBe(2);
    expect(st.gain).toEqual({ hp: 0, atk: 0, mag: 0, def: 0, res: 0, spd: 0 });
  });

  it('多级连升与满级封顶：溢出经验不滚存', () => {
    const map = {};
    const ups = addXp(map, 'mage', 1_000_000, () => 0);
    const st = heroLevel(map, 'mage');
    expect(st.lv).toBe(LEVEL_CAP);
    expect(st.xp).toBe(0);
    expect(ups).toBe(LEVEL_CAP - 1);
  });

  it('leveledHero 叠加成长且不污染基础配置；无记录返回原配置', () => {
    const map = {};
    addXp(map, 'guard', 400, () => 0);
    const lv = leveledHero('guard', map);
    expect(lv.hp).toBe(PARTY.guard.hp + heroLevel(map, 'guard').gain.hp);
    expect(PARTY.guard.hp).toBe(2200);
    expect(leveledHero('guard', {})).toBe(PARTY.guard);
  });

  it('编队携带等级：战斗单位使用成长后的数值', () => {
    const map = {};
    addXp(map, 'swordsman', 200, () => 0);
    const run = newRun({ party: partyFromOrder(defaultSave().partyOrder, map) });
    chooseNode(run, 'fight');
    const s = battleOf(run);
    const u = s.units.find(x => x.cfg.id === 'swordsman')!;
    expect(u.maxHp).toBe(PARTY.swordsman.hp + heroLevel(map, 'swordsman').gain.hp);
  });
});

describe('战斗经验与入档', () => {
  it('settleBattle 累计经验：胜全额、负六折', () => {
    const run = newRun();
    chooseNode(run, 'fight');
    const s = battleOf(run);
    s.result = 'win';
    settleBattle(run, s);
    expect(run.xp).toBe(xpForBattle(1, true));

    const run2 = newRun();
    chooseNode(run2, 'fight');
    const s2 = battleOf(run2);
    s2.result = 'lose';
    settleBattle(run2, s2);
    expect(run2.xp).toBe(xpForBattle(1, false));
  });

  it('finishRun 发放经验：全员各得一份，汇总升级次数', () => {
    const save = defaultSave();
    const run = newRun();
    run.xp = 200; // = Lv1→2 所需
    run.phase = 'lost';
    const sum = finishRun(save, run, () => 0.99); // 属性判定全失败，只验证等级
    expect(sum.xpGained).toBe(200);
    expect(sum.levelsGained).toBe(6);
    for (const id of Object.keys(PARTY)) expect(save.levels[id].lv).toBe(2);
  });

  it('heroProgress：显示当前等级/经验/所需', () => {
    const save = defaultSave();
    addXp(save.levels, 'healer', 30, () => 0.99);
    const p = heroProgress(save, 'healer');
    expect(p).toEqual({ lv: 1, xp: 30, need: 200, cap: 20 });
  });

  it('存档向前兼容：旧档无 levels 字段按空处理', () => {
    const store = {
      getItem: () => JSON.stringify({ dust: 7, stars: { mage: 2 } }),
      setItem: () => {},
      removeItem: () => {},
    };
    const s = loadSave(store);
    expect(s.dust).toBe(7);
    expect(s.levels).toEqual({});
  });
});
