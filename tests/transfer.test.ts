import { describe, it, expect } from 'vitest';
import {
  addXp, availableTransfers, heroLevel, leveledHero, LEVEL_CAP, LEVEL_CAP_POST,
} from '../src/meta/level';
import { defaultSave, partyFromOrder, finishRun, heroProgress, loadSave } from '../src/meta/save';
import { doTransfer } from '../src/meta/transfer';
import { TRANSFERS, transfersOf } from '../config/transfers';
import { PARTY, SKILLS } from '../config/battle';
import { newRun, chooseNode, battleOf } from '../src/run/run';

const MAX_XP = 1_000_000;

describe('转职', () => {
  it('分支数据完整：每英雄2条、技能组3件、标志技存在且并入SKILLS', () => {
    for (const id of Object.keys(PARTY)) {
      const opts = transfersOf(id);
      expect(opts).toHaveLength(2);
      for (const t of opts) {
        expect(t.skills).toHaveLength(3);
        expect(t.skills).toContain(t.signature);
        expect(SKILLS[t.signature]).toBeDefined();
      }
    }
    expect(TRANSFERS).toHaveLength(12);
  });

  it('Lv20 才可转职；成功后不可重复；他人分支拒绝', () => {
    const save = defaultSave();
    expect(availableTransfers(save.levels, save.classes, 'swordsman')).toHaveLength(0);
    expect(doTransfer(save, 'swordsman', '破军剑圣')).toBe(false); // 未达等级
    addXp(save.levels, 'swordsman', MAX_XP, () => 0.99);
    expect(heroLevel(save.levels, 'swordsman').lv).toBe(LEVEL_CAP);
    expect(availableTransfers(save.levels, save.classes, 'swordsman')).toHaveLength(2);
    expect(doTransfer(save, 'swordsman', '影袭刺客')).toBe(false); // 格斗家的分支
    expect(doTransfer(save, 'swordsman', '破军剑圣')).toBe(true);
    expect(save.classes.swordsman).toBe('破军剑圣');
    expect(doTransfer(save, 'swordsman', '守护剑圣')).toBe(false); // 不可重复
    expect(availableTransfers(save.levels, save.classes, 'swordsman')).toHaveLength(0);
  });

  it('转职后配置：职业名/定位/技能组替换、属性按分支重分配、全局不污染', () => {
    const save = defaultSave();
    addXp(save.levels, 'swordsman', MAX_XP, () => 0.99); // 属性成长全失败，只升等级
    doTransfer(save, 'swordsman', '破军剑圣');
    const cfg = leveledHero('swordsman', save.levels, save.classes.swordsman);
    expect(cfg.cls).toBe('破军剑圣');
    expect(cfg.role).toBe('终极近战输出');
    expect(cfg.skills).toEqual(['armorBreak', 'galeSlash', 'armyBreaker']);
    expect(cfg.atk).toBe(Math.round(PARTY.swordsman.atk * 1.12));
    expect(cfg.def).toBe(Math.round(PARTY.swordsman.def * 0.96));
    expect(PARTY.swordsman.atk).toBe(150);
    expect(PARTY.swordsman.cls).toBe('剑圣');
  });

  it('转职后等级上限30，成长按新分支星判定', () => {
    const save = defaultSave();
    addXp(save.levels, 'swordsman', MAX_XP, () => 0.99);
    doTransfer(save, 'swordsman', '破军剑圣');
    addXp(save.levels, 'swordsman', MAX_XP, () => 0.99, save.classes.swordsman);
    expect(heroLevel(save.levels, 'swordsman').lv).toBe(LEVEL_CAP_POST);
    expect(heroProgress(save, 'swordsman')).toEqual({ lv: LEVEL_CAP_POST, xp: 0, need: 0, cap: LEVEL_CAP_POST });

    // 成长星差：破军剑圣 速4(65%) vs 基础剑圣 速3(50%)；rng=0.55 只有转职后涨速
    const mapA = {};
    addXp(mapA, 'swordsman', 200, () => 0.55);
    const mapB = {};
    addXp(mapB, 'swordsman', 200, () => 0.55, '破军剑圣');
    expect(heroLevel(mapA, 'swordsman').gain.spd).toBe(0);
    expect(heroLevel(mapB, 'swordsman').gain.spd).toBe(1);
  });

  it('战斗使用转职后的技能与数值', () => {
    const save = defaultSave();
    addXp(save.levels, 'swordsman', MAX_XP, () => 0.99);
    doTransfer(save, 'swordsman', '破军剑圣');
    const run = newRun({ party: partyFromOrder(save.partyOrder, save.levels, save.classes) });
    chooseNode(run, 'fight');
    const s = battleOf(run);
    const u = s.units.find(x => x.cfg.id === 'swordsman')!;
    expect(u.cfg.cls).toBe('破军剑圣');
    expect(u.cfg.skills).toContain('armyBreaker');
  });

  it('finishRun 经验按转职后上限结算（不再封顶Lv20）', () => {
    const save = defaultSave();
    addXp(save.levels, 'healer', MAX_XP, () => 0.99); // Lv20
    doTransfer(save, 'healer', '神谕祭司');
    const run = newRun({ party: partyFromOrder(save.partyOrder, save.levels, save.classes) });
    run.xp = 960; // Lv20→21 所需
    run.phase = 'lost';
    const sum = finishRun(save, run, () => 0.99);
    expect(save.levels.healer.lv).toBe(21);
    expect(sum.levelsGained).toBeGreaterThanOrEqual(1);
  });

  it('存档往返保留 classes；旧档缺字段兼容', () => {
    const data: Record<string, string> = {};
    const store = {
      getItem: (k: string) => data[k] ?? null,
      setItem: (k: string, v: string) => { data[k] = v; },
      removeItem: (k: string) => { delete data[k]; },
    };
    const save = defaultSave();
    save.classes.swordsman = '破军剑圣';
    store.setItem('sizilian.meta.v1', JSON.stringify(save));
    expect(loadSave(store).classes.swordsman).toBe('破军剑圣');

    store.setItem('sizilian.meta.v1', JSON.stringify({ dust: 1 }));
    expect(loadSave(store).classes).toEqual({});
  });
});
