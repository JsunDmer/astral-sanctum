import { describe, it, expect } from 'vitest';
import { PARTY } from '../config/battle';
import { ENEMIES } from '../config/enemies';
import { createBattle } from '../src/battle/state';
import { stepOnce } from '../src/battle/engine';
import { playerAttack, useComboBurst } from '../src/battle/actions';
import { newRun, swapRunParty, settleBattle } from '../src/run/run';
import {
  defaultSave, claimMilestone, saveActiveRun, loadActiveRun, clearActiveRun, type KVStore,
} from '../src/meta/save';
import { pullHeroes, GACHA } from '../src/meta/gacha';
import { biomeForFloor } from '../src/ui/lighting';

function memStore(): KVStore {
  const m = new Map<string, string>();
  return {
    getItem: k => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: k => { m.delete(k); },
  };
}

describe('星辉连携（Combo Points 主动爆发）', () => {
  it('消耗1点连携造成伤害、附攻+35%且不消耗当前回合，倒地/挑飞期间延长窗口+6t', () => {
    const s = createBattle(PARTY, ENEMIES.skeleton);
    stepOnce(s);
    const uid = s.activeUnitId!;
    expect(uid).toBeTruthy();
    s.comboPoints = 2;
    s.boss.comboState = 'topple';
    s.boss.comboUntil = s.tick + 10;
    const hpBefore = s.boss.hp;

    const res = useComboBurst(s, uid);
    expect(res.dmg).toBeGreaterThan(0);
    expect(res.extended).toBe(true);
    expect(s.boss.hp).toBeLessThan(hpBefore);
    expect(s.comboPoints).toBe(1);
    expect(s.activeUnitId).toBe(uid); // 不消耗本回合
    expect(s.boss.comboUntil).toBe(s.tick + 16);
    const actor = s.units.find(u => u.cfg.id === uid)!;
    expect(actor.buffs.some(b => b.source === 'comboBurst' && b.atkPct === 0.35)).toBe(true);
  });

  it('连携点不足时拒绝发动', () => {
    const s = createBattle(PARTY, ENEMIES.skeleton);
    stepOnce(s);
    const uid = s.activeUnitId!;
    s.comboPoints = 0;
    expect(() => useComboBurst(s, uid)).toThrow();
  });
});

describe('单步推进引擎 stepOnce', () => {
  it('每次只推进一个行动点，把玩家回合与 Boss 回合拆开供前端演出', () => {
    const s = createBattle(PARTY, ENEMIES.skeleton);
    const first = stepOnce(s);
    expect(['player', 'boss']).toContain(first);
    if (first === 'player') expect(s.activeUnitId).toBeTruthy();
  });
});

describe('本轮爬塔断点续玩 & 成长里程碑', () => {
  it('保存与恢复进行中的爬塔进度；战斗中落盘自动退回层前地图避免脏状态', () => {
    const store = memStore();
    const run = newRun();
    run.floor = 7;
    run.gold = 35;
    run.phase = 'battle';
    saveActiveRun(run, store);

    const loaded = loadActiveRun(store);
    expect(loaded).not.toBeNull();
    expect(loaded!.floor).toBe(7);
    expect(loaded!.gold).toBe(35);
    expect(loaded!.phase).toBe('map');

    clearActiveRun(store);
    expect(loadActiveRun(store)).toBeNull();
  });

  it('里程碑赏金只发放一次', () => {
    const save = defaultSave();
    const startDust = save.dust;
    const first = claimMilestone(save, 'first_smash');
    expect(first).not.toBeNull();
    expect(save.dust).toBe(startDust + first!.dust);
    expect(claimMilestone(save, 'first_smash')).toBeNull();
    expect(save.dust).toBe(startDust + first!.dust);
  });
});

describe('20层 3D 光影主题 Biome 映射', () => {
  it('每 5 层平滑切换一套场景光影主题', () => {
    expect(biomeForFloor(1)).toBe('dusk');
    expect(biomeForFloor(5)).toBe('dusk');
    expect(biomeForFloor(6)).toBe('moon');
    expect(biomeForFloor(10)).toBe('moon');
    expect(biomeForFloor(11)).toBe('lava');
    expect(biomeForFloor(15)).toBe('lava');
    expect(biomeForFloor(16)).toBe('abyss');
    expect(biomeForFloor(20)).toBe('abyss');
  });
});

describe('地图临阵换位、战绩 MVP 统计与抽卡保底', () => {
  it('swapRunParty 互换前后卫与槽位且不影响其余角色', () => {
    const run = newRun();
    expect(run.party.swordsman.front).toBe(true);
    expect(run.party.mage.front).toBe(false);
    expect(swapRunParty(run, 'swordsman', 'mage')).toBe(true);
    expect(run.party.swordsman.front).toBe(false);
    expect(run.party.swordsman.slot).toBe(2);
    expect(run.party.mage.front).toBe(true);
    expect(run.party.mage.slot).toBe(0);
  });

  it('战斗伤害正确累计到最高单发与各英雄输出，并合并进 RunState', () => {
    const run = newRun();
    const s = createBattle(run.party, ENEMIES.skeleton);
    stepOnce(s);
    const uid = s.activeUnitId!;
    playerAttack(s, uid, null);
    expect(s.stats!.maxHit).toBeGreaterThan(0);
    expect(s.stats!.damageByHero[uid]).toBeGreaterThan(0);
    s.result = 'win';
    settleBattle(run, s);
    expect(run.stats.maxHit).toBe(s.stats!.maxHit);
    expect(run.stats.damageByHero![uid]).toBe(s.stats!.damageByHero[uid]);
  });

  it('抽卡十连必出 SR 以上，且累计 30 抽触发 SSR 保底重置计数', () => {
    const save = defaultSave();
    save.dust = 2000;
    // 恒定 rng = 0.5 落在 N/R 区间（避开 SSR/SR），十连第 10 抽应强制保底 SR+
    const ten = pullHeroes(save, 10, () => 0.5)!;
    expect(ten.some(r => r.rarity === 'SR' || r.rarity === 'SSR')).toBe(true);

    // 直接将保底推到第 29 抽，下一抽必出 SSR 且重置 pity = 0
    save.pity = GACHA.pityMax - 1;
    const [pityHit] = pullHeroes(save, 1, () => 0.5)!;
    expect(pityHit.rarity).toBe('SSR');
    expect(save.pity).toBe(0);
  });
});
