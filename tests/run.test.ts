import { describe, it, expect } from 'vitest';
import {
  newRun, battleOf, settleBattle, currentRewards, advanceFloor, chooseNode, rollNodes, skipReward,
  buyShopRelic, buyShopHeal, rerollShopRelic, resolveEventChoice, SHOP_RELIC_COST, SHOP_HEAL_COST, SHOP_REROLL_COST,
} from '../src/run/run';
import { stepBattle, autoPlayerAction } from '../src/battle/engine';
import { unitById } from '../src/battle/state';
import { tryComboAdvance } from '../src/battle/combo';
import { TOWER, TOWER_TOTAL, POST_BATTLE_HEAL, REVIVE_HP_PCT } from '../config/tower';
import { RELICS } from '../config/relics';
import { PARTY } from '../config/battle';

/** 战斗并结算到reward/won/lost */
function fightToSettle(run: ReturnType<typeof newRun>) {
  const s = battleOf(run);
  let guard = 0;
  while (s.result === 'ongoing' && guard++ < 20000) {
    stepBattle(s);
    if (s.activeUnitId) autoPlayerAction(s, s.activeUnitId);
  }
  expect(s.result).not.toBe('ongoing');
  settleBattle(run, s);
  return s;
}

describe('爬塔Run流程', () => {
  it('新Run从第1层开始，先选择路径再进入战斗', () => {
    const run = newRun();
    expect(run.floor).toBe(1);
    expect(run.phase).toBe('map');
    expect(run.nodes).toEqual(['fight']); // 教学层固定战斗
    chooseNode(run, 'fight');
    expect(run.phase).toBe('battle');
    const s = battleOf(run);
    expect(s.boss.cfg.name).toBe('骷髅战士');
    expect(s.units.every(u => u.hp === u.maxHp)).toBe(true);
  });

  it('胜利结算：存活HP携带+休整，阵亡者30%复活，进入奖励阶段', () => {
    const run = newRun();
    chooseNode(run, 'fight');
    const s = battleOf(run);
    unitById(s, 'fighter').hp = 100;
    unitById(s, 'healer').alive = false;
    unitById(s, 'healer').hp = 0;
    s.result = 'win';
    settleBattle(run, s);
    expect(run.phase).toBe('reward');
    expect(run.hp.fighter).toBe(Math.round(100 + 1400 * POST_BATTLE_HEAL));
    expect(run.hp.healer).toBe(Math.round(1200 * REVIVE_HP_PCT));
  });

  it('领取遗物后进入下一层地图且修正生效，全局配置不被污染', () => {
    const run = newRun();
    chooseNode(run, 'fight');
    const s = battleOf(run);
    s.result = 'win';
    settleBattle(run, s);
    advanceFloor(run, 'guardCloak'); // 全队最大HP+15%
    expect(run.floor).toBe(2);
    expect(run.phase).toBe('map');
    chooseNode(run, 'fight');
    const s2 = battleOf(run);
    expect(unitById(s2, 'swordsman').maxHp).toBe(Math.round(1600 * 1.15));
    expect(PARTY.swordsman.hp).toBe(1600); // 共享配置未被修改
  });

  it('连携核心遗物：倒地窗口12→16t', () => {
    const run = newRun();
    run.relics.push('chainCore');
    chooseNode(run, 'fight');
    const s = battleOf(run);
    s.boss.comboState = 'break'; s.boss.comboUntil = 999;
    tryComboAdvance(s, 'topple', 999);
    expect(s.boss.comboState).toBe('topple');
    expect(s.boss.comboUntil - s.tick).toBe(16);
  });

  it('塔顶胜利=登顶；失败=本轮结束', () => {
    const run = newRun();
    run.floor = TOWER_TOTAL;
    run.nodes = rollNodes(TOWER_TOTAL);
    chooseNode(run, 'boss');
    const s = battleOf(run);
    s.result = 'win';
    settleBattle(run, s);
    expect(run.phase).toBe('won');

    const run2 = newRun();
    chooseNode(run2, 'fight');
    const s2 = battleOf(run2);
    s2.result = 'lose';
    settleBattle(run2, s2);
    expect(run2.phase).toBe('lost');
  });
});

describe('路径节点', () => {
  it('节点生成：第1层固定战斗，第10层固定决战，中层为战斗+支路', () => {
    expect(rollNodes(1)).toEqual(['fight']);
    expect(rollNodes(TOWER_TOTAL)).toEqual(['boss']);
    for (let f = 2; f < TOWER_TOTAL; f++) {
      const nodes = rollNodes(f, () => 0.99);
      expect(nodes[0]).toBe('fight');
      expect(nodes).toHaveLength(2);
      expect(['elite', 'rest', 'treasure', 'shop', 'event']).toContain(nodes[1]);
    }
  });

  it('层表精英层不出精英支路，避免双重精英', () => {
    for (let f = 2; f < TOWER_TOTAL; f++) {
      if (!TOWER[f - 1].elite) continue;
      for (let i = 0; i < 10; i++) {
        expect(rollNodes(f)).not.toContain('elite');
      }
    }
  });

  it('精英支路：敌人带精英缩放，奖励4选1', () => {
    const run = newRun();
    run.floor = 2;
    run.nodes = ['fight', 'elite'];
    chooseNode(run, 'elite');
    expect(run.phase).toBe('battle');
    const s = battleOf(run);
    expect(s.boss.cfg.name.startsWith('精英·')).toBe(true);
    expect(currentRewards(run, () => 0.5)).toHaveLength(4);
  });

  it('休整节点：全员回复25%，直接推进到下一层，无战斗', () => {
    const run = newRun();
    chooseNode(run, 'fight');
    const s = battleOf(run);
    unitById(s, 'swordsman').hp = 800; // 带伤取胜，休整才有增量
    s.result = 'win';
    settleBattle(run, s);
    const beforeHp = { ...run.hp };
    run.phase = 'map';
    run.nodes = ['fight', 'rest'];
    run.floor = 2;
    const out = chooseNode(run, 'rest')!;
    expect(out.battle).toBe(false);
    expect(run.phase).toBe('map');
    expect(run.floor).toBe(3);
    expect(run.hp.swordsman).toBeGreaterThan(beforeHp.swordsman);
    expect(run.hp.swordsman).toBeLessThanOrEqual(run.maxHp.swordsman);
  });

  it('宝箱节点：立即获得一件未拥有的遗物并推进', () => {
    const run = newRun();
    run.phase = 'map';
    run.floor = 2;
    run.nodes = ['fight', 'treasure'];
    const out = chooseNode(run, 'treasure', () => 0) as { relicId?: string };
    expect(out.relicId).toBeTruthy();
    expect(run.relics).toContain(out.relicId);
    expect(RELICS.some(r => r.id === out.relicId)).toBe(true);
    expect(run.floor).toBe(3);
  });

  it('遗物全部集齐：奖励返回空，skipReward 全员回20%并前进', () => {
    const run = newRun();
    run.floor = 2;
    run.phase = 'reward';
    run.node = 'fight';
    run.relics = RELICS.map(r => r.id);
    expect(currentRewards(run)).toHaveLength(0);
    run.hp = { swordsman: 800 };
    run.maxHp = { swordsman: 1600 };
    skipReward(run);
    expect(run.floor).toBe(3);
    expect(run.phase).toBe('map');
    expect(run.hp.swordsman).toBe(800 + Math.round(1600 * 0.2));
  });

  it('全自动整轮：地图→战斗→奖励→地图闭环，必在有限步内终结', () => {
    for (let i = 0; i < 8; i++) {
      const run = newRun();
      let guard = 0;
      while ((run.phase === 'map' || run.phase === 'battle' || run.phase === 'reward') && guard++ < 120) {
        if (run.phase === 'map') {
          chooseNode(run, run.nodes.includes('fight') ? 'fight' : run.nodes[0]);
        } else if (run.phase === 'battle') {
          fightToSettle(run);
        } else {
          const choices = currentRewards(run);
          expect(choices.length).toBeGreaterThan(0);
          advanceFloor(run, choices[0].id);
        }
      }
      expect(['won', 'lost']).toContain(run.phase);
    }
  });

  it('遗物池扩容至 26 件，质变遗物（开局连携点）即时生效', () => {
    expect(RELICS.length).toBeGreaterThanOrEqual(26);
    const run = newRun();
    run.relics.push('celestialWatch');
    chooseNode(run, 'fight');
    const s = battleOf(run);
    expect(s.comboPoints).toBe(1);
  });

  it('圣殿奇遇节点：进入 event 阶段并可完成抉择推进下一层', () => {
    const run = newRun();
    run.floor = 3;
    run.nodes = ['fight', 'event'];
    const out = chooseNode(run, 'event', () => 0)!;
    expect(out.event).toBe(true);
    expect(run.phase).toBe('event');
    expect(run.activeEventId).toBeTruthy();
    const res = resolveEventChoice(run, 1)!; // 第2个选项无金币门槛
    expect(res.message.length).toBeGreaterThan(0);
    expect(run.phase).toBe('map');
    expect(run.floor).toBe(4);
  });

  it('商店升级：支持刷新专属遗物、直购镇店遗物与圣泉休整', () => {
    const run = newRun();
    run.floor = 4;
    run.gold = SHOP_RELIC_COST + SHOP_HEAL_COST + SHOP_REROLL_COST + 10;
    run.hp = { swordsman: 500 };
    run.maxHp = { swordsman: 1600 };
    run.nodes = ['fight', 'shop'];
    chooseNode(run, 'shop', () => 0);
    const firstRelic = run.shopRelicId;
    expect(firstRelic).toBeTruthy();
    expect(rerollShopRelic(run, () => 0.5)).toBe(true);
    expect(run.shopRelicId).not.toBe(firstRelic);
    const bought = buyShopRelic(run);
    expect(bought).toBeTruthy();
    expect(run.relics).toContain(bought);
    expect(buyShopHeal(run)).toBe(true);
    expect(run.hp.swordsman).toBeGreaterThan(500);
    expect(buyShopHeal(run)).toBe(false); // 单次进店限1次
  });
});
