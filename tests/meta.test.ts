import { describe, it, expect } from 'vitest';
import {
  defaultSave, loadSave, writeSave, resetSave, SAVE_KEY, STAR_MAX, partyFromOrder,
  starBonusMods, runPayout, finishRun, type KVStore,
} from '../src/meta/save';
import { pullHeroes, pullCost, GACHA } from '../src/meta/gacha';
import { newRun, chooseNode, battleOf } from '../src/run/run';
import { PARTY } from '../config/battle';

function memStore(): KVStore & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return {
    data,
    getItem: k => data[k] ?? null,
    setItem: (k, v) => { data[k] = v; },
    removeItem: k => { delete data[k]; },
  };
}

describe('存档 MetaSave', () => {
  it('默认档：初始星尘、全员1星、默认编队、空图鉴', () => {
    const s = defaultSave();
    expect(s.dust).toBe(120);
    expect(Object.values(s.stars).every(v => v === 1)).toBe(true);
    expect(s.partyOrder).toHaveLength(6);
    expect(s.relicsSeen).toEqual([]);
  });

  it('读写往返：写出的档能完整读回', () => {
    const store = memStore();
    const s = defaultSave();
    s.dust = 999; s.bestFloor = 7; s.relicsSeen.push('warCharm');
    writeSave(s, store);
    const back = loadSave(store);
    expect(back.dust).toBe(999);
    expect(back.bestFloor).toBe(7);
    expect(back.relicsSeen).toContain('warCharm');
  });

  it('损坏的存档回退默认档；reset后清空', () => {
    const store = memStore();
    store.data[SAVE_KEY] = '{bad json';
    expect(loadSave(store).dust).toBe(120);
    const s = defaultSave(); s.dust = 5;
    writeSave(s, store);
    const fresh = resetSave(store);
    expect(fresh.dust).toBe(120);
    expect(store.getItem(SAVE_KEY)).toBeNull();
  });

  it('旧档缺字段时向前兼容合并', () => {
    const store = memStore();
    store.data[SAVE_KEY] = JSON.stringify({ dust: 50, stars: { swordsman: 3 } });
    const s = loadSave(store);
    expect(s.dust).toBe(50);
    expect(s.stars.swordsman).toBe(3);
    expect(s.stars.mage).toBe(1); // 补默认
    expect(s.partyOrder).toHaveLength(6);
  });
});

describe('编队与星级加成', () => {
  it('编队顺序决定前卫/后备与槽位', () => {
    const party = partyFromOrder(['healer', 'swordsman', 'fighter', 'lancer', 'guard', 'mage']);
    expect(party.healer.front).toBe(true);
    expect(party.healer.slot).toBe(0);
    expect(party.guard.front).toBe(false);
    expect(party.guard.slot).toBe(1); // 第5人=后备2号，与slot1前卫成对
    expect(party.swordsman.front).toBe(true);
    expect(party.mage.slot).toBe(2);
  });

  it('非法顺序净化：去重、补缺、去未知', () => {
    const party = partyFromOrder(['healer', 'healer', 'unknown', 'mage']);
    expect(Object.keys(party)).toHaveLength(6);
    expect(party.healer.front).toBe(true);
    expect(party.swordsman).toBeDefined();
  });

  it('星级加成：每多1星全队HP+1.5%、攻+1%', () => {
    const s = defaultSave();
    expect(starBonusMods(s)).toEqual({ hpPct: 0, atkPct: 0 });
    s.stars.swordsman = 3; // +2星
    s.stars.mage = 5;      // +4星
    const m = starBonusMods(s);
    expect(m.hpPct).toBeCloseTo(6 * 0.015, 10);
    expect(m.atkPct).toBeCloseTo(6 * 0.01, 10);
  });

  it('星级加成注入战斗：extraMods生效且不污染全局', () => {
    const run = newRun({ extraMods: { hpPct: 0.1 } });
    chooseNode(run, 'fight');
    const s = battleOf(run);
    const u = s.units.find(x => x.cfg.id === 'swordsman')!;
    expect(u.maxHp).toBe(Math.round(1600 * 1.1));
    expect(PARTY.swordsman.hp).toBe(1600);
  });
});

describe('Run结算收益', () => {
  it('星尘收益：战斗+2、精英+3、登顶+20', () => {
    const run = newRun();
    run.stats.fights = 8;
    run.stats.eliteWins = 2;
    expect(runPayout(run)).toBe(16 + 6);
    run.phase = 'won';
    run.stats.fights = 10;
    expect(runPayout(run)).toBe(20 + 6 + 20);
  });

  it('finishRun：入档星尘/最佳层/登顶数/遗物图鉴', () => {
    const save = defaultSave();
    const run = newRun();
    run.floor = 6;
    run.phase = 'lost';
    run.stats.fights = 5; run.stats.eliteWins = 1;
    run.relics = ['warCharm', 'chainCore'];
    const sum = finishRun(save, run);
    expect(sum.dustGained).toBe(10 + 3);
    expect(sum.newBest).toBe(true);
    expect(save.bestFloor).toBe(6);
    expect(save.clears).toBe(0);
    expect(save.relicsSeen).toEqual(['warCharm', 'chainCore']);

    const run2 = newRun();
    run2.floor = 10; run2.phase = 'won';
    run2.stats.fights = 10;
    const sum2 = finishRun(save, run2);
    expect(sum2.won).toBe(true);
    expect(save.clears).toBe(1);
    expect(save.dust).toBe(120 + 13 + 40); // 初始120 + 第一轮13 + 第二轮(20+20)
  });
});

describe('英雄招募', () => {
  it('星尘不足：返回null且不扣费不改档', () => {
    const save = defaultSave();
    save.dust = 10;
    expect(pullHeroes(save, 1, () => 0)).toBeNull();
    expect(save.dust).toBe(10);
    expect(save.pulls).toBe(0);
  });

  it('单抽：扣30星尘、随机英雄升1星', () => {
    const save = defaultSave();
    const [r] = pullHeroes(save, 1, () => 0)!; // rng=0 → 第一位英雄
    expect(save.dust).toBe(90);
    expect(r.starBefore).toBe(1);
    expect(r.starAfter).toBe(2);
    expect(save.stars[r.heroId]).toBe(2);
    expect(save.pulls).toBe(1);
  });

  it('十连：扣270、产生10次结果', () => {
    const save = defaultSave();
    save.dust = 300;
    let i = 0;
    const rs = pullHeroes(save, 10, () => (i++ % 6) / 6)!; // 轮转命中不同英雄，避免满星溢出返还
    expect(rs).toHaveLength(10);
    expect(save.dust).toBe(30);
    expect(pullCost(10)).toBe(GACHA.tenCost);
  });

  it('满星重复：不再升星，返还溢出星尘', () => {
    const save = defaultSave();
    save.stars.swordsman = STAR_MAX;
    const [r] = pullHeroes(save, 1, () => 0)!;
    expect(r.overflow).toBe(true);
    expect(r.starAfter).toBe(STAR_MAX);
    expect(save.dust).toBe(120 - 30 + GACHA.overflowDust);
  });
});
