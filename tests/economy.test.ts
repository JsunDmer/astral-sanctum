import { describe, it, expect } from 'vitest';
import { newRun, chooseNode, battleOf, settleBattle, buyItem, leaveShop, rollNodes } from '../src/run/run';
import { createBattle, unitById } from '../src/battle/state';
import { useItem } from '../src/battle/actions';
import { PARTY, RULES } from '../config/battle';
import { ENEMIES } from '../config/enemies';

describe('金币与商店', () => {
  it('战斗胜利得金币：普通10 / 精英20', () => {
    const run = newRun();
    chooseNode(run, 'fight');
    const s = battleOf(run);
    s.result = 'win';
    settleBattle(run, s);
    expect(run.gold).toBe(10);

    const run2 = newRun();
    run2.floor = 2;
    run2.nodes = ['fight', 'elite'];
    chooseNode(run2, 'elite');
    const s2 = battleOf(run2);
    s2.result = 'win';
    settleBattle(run2, s2);
    expect(run2.gold).toBe(20);
  });

  it('商店节点：进入shop阶段、限购1、金币不足拒绝、离开前进一层', () => {
    const run = newRun();
    run.floor = 3;
    run.nodes = ['fight', 'shop'];
    const out = chooseNode(run, 'shop')!;
    expect(out.shop).toBe(true);
    expect(run.phase).toBe('shop');
    run.gold = 100;
    expect(buyItem(run, 'potion')).toBe(true);
    expect(run.gold).toBe(75);
    expect(run.items.potion).toBe(1);
    expect(buyItem(run, 'potion')).toBe(false); // 限购1
    run.gold = 10;
    expect(buyItem(run, 'incense')).toBe(false); // 金币不足
    leaveShop(run);
    expect(run.phase).toBe('map');
    expect(run.floor).toBe(4);
  });

  it('支路池包含商店节点', () => {
    const kinds = new Set<string>();
    for (let i = 0; i < 300; i++) for (const n of rollNodes(2)) kinds.add(n);
    expect(kinds.has('shop')).toBe(true);
  });
});

describe('战斗道具', () => {
  function battleWith(items: Record<string, number>) {
    const party = {
      swordsman: { ...PARTY.swordsman, front: true },
      healer: { ...PARTY.healer, front: false },
    };
    const s = createBattle(party, ENEMIES.skeleton, { items });
    s.activeUnitId = 'swordsman';
    unitById(s, 'swordsman').gauge = RULES.gaugeMax;
    return s;
  }

  it('治疗药水：回复最低血前卫35%，消耗回合与道具', () => {
    const s = battleWith({ potion: 2 });
    unitById(s, 'swordsman').hp = 800;
    useItem(s, 'swordsman', 'potion');
    expect(unitById(s, 'swordsman').hp).toBeCloseTo(800 + 1600 * 0.35, 5);
    expect(s.items.potion).toBe(1);
    expect(s.activeUnitId).toBeNull();
    expect(unitById(s, 'swordsman').gauge).toBe(RULES.itemRetainGauge);
  });

  it('复活熏香：复活阵亡者50%HP为后备；无阵亡时拒绝', () => {
    const s = battleWith({ incense: 1 });
    expect(() => useItem(s, 'swordsman', 'incense')).toThrow();
    const h = unitById(s, 'healer');
    h.alive = false; h.hp = 0;
    useItem(s, 'swordsman', 'incense');
    expect(h.alive).toBe(true);
    expect(h.hp).toBe(Math.round(h.maxHp * 0.5));
    expect(h.front).toBe(false);
    expect(s.items.incense).toBeUndefined(); // 用尽删除
  });

  it('磨刀石：行动者攻击+40%；道具不足拒绝', () => {
    const s = battleWith({ whetstone: 1 });
    useItem(s, 'swordsman', 'whetstone');
    const b = unitById(s, 'swordsman').buffs.find(x => x.source === 'whetstone')!;
    expect(b.atkPct).toBeCloseTo(0.4);
    expect(() => useItem(s, 'swordsman', 'whetstone')).toThrow();
  });

  it('battleOf与Run共享道具引用：战斗内使用后 run.items 同步扣除', () => {
    const run = newRun();
    run.items = { potion: 1 };
    chooseNode(run, 'fight');
    const s = battleOf(run);
    unitById(s, 'swordsman').hp = 100;
    s.activeUnitId = 'swordsman';
    useItem(s, 'swordsman', 'potion');
    expect(run.items.potion).toBeUndefined();
  });
});
