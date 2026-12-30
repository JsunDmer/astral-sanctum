/**
 * 玩家指令执行：普攻/技能/切换（设计文档2.3、2.4.2）。
 * 所有伤害与状态变更都走这里，保证UI与单测同一套逻辑。
 */
import { RULES, SKILLS } from '../../config/battle';
import { itemById } from '../../config/items';
import type { Action, BattleState, ComboTag, SkillConfig, Unit } from './types';
import { addLog, benchOf, checkResult, effAtk, unitById } from './state';
import { addBreakPower, bossDamageTakenMul, bossEffectiveDef, smashMulOf, tryComboAdvance } from './combo';
import { traitSum } from './traits';

/** 累加单场输出统计（最高单发 + 各英雄总输出），用于战后 MVP 复盘 */
function recordHeroDmg(s: BattleState, heroId: string, dmg: number): void {
  const val = Math.round(dmg);
  if (val <= 0) return;
  if (!s.stats) s.stats = { maxHit: 0, smashes: 0, damageByHero: {} };
  if (val > s.stats.maxHit) s.stats.maxHit = val;
  s.stats.damageByHero[heroId] = (s.stats.damageByHero[heroId] ?? 0) + val;
}

/** 当前行动者可选的指令（冷却/切换CD过滤后），供UI渲染按钮 */
export function availableActions(s: BattleState, unitId: string): Action[] {
  const u = unitById(s, unitId);
  const acts: Action[] = [{ type: 'basic' }];
  for (const id of u.cfg.skills) {
    if ((u.cooldowns[id] ?? 0) <= 0) acts.push({ type: 'skill', skillId: id });
  }
  const bench = benchOf(s, u);
  if (bench && bench.alive && s.tick >= s.slotSwitchReadyAt[u.cfg.slot]) {
    acts.push({ type: 'switch' });
  }
  return acts;
}

/**
 * 执行攻击（skillId=null为普攻）。
 * 伤害公式：atk×power×100/(100+def)，再乘Boss受伤倍率与状态加成。
 */
export function playerAttack(s: BattleState, unitId: string, skillId: string | null): void {
  const u = unitById(s, unitId);
  const skill: SkillConfig | null = skillId ? SKILLS[skillId] : null;
  if (skillId && !skill) throw new Error(`未知技能: ${skillId}`);
  if (skill && (u.cooldowns[skillId!] ?? 0) > 0) throw new Error(`技能冷却中: ${skillId}`);

  if (skill && (skill.kind === 'buff' || skill.kind === 'heal')) {
    applySupport(s, u, skill);
  } else {
    const power = skill ? skill.power : u.cfg.basic.power;
    const comboPower = skill ? skill.comboPower : 0;
    const tag: ComboTag = skill ? skill.tag : 'none';
    const isMagic = skill?.kind === 'magic';
    const atkStat = isMagic ? u.cfg.mag : effAtk(u, s.tick);
    // 特性：破甲专精无视部分物理防御
    const pierce = isMagic ? 0 : traitSum(u.cfg, 'physDefPierce');
    const defense = (isMagic ? s.boss.cfg.res : bossEffectiveDef(s)) * (1 - pierce);
    let dmg = atkStat * power * (100 / (100 + defense));
    dmg *= bossDamageTakenMul(s);
    // 特性：元素精通 / 遗物奥术增幅 / 背刺大师（对更慢的敌人）/ 弱点洞察（对残血敌人）
    if (isMagic) dmg *= 1 + traitSum(u.cfg, 'magicDmgPct') + s.mods.magicDmgPct;
    const bossSpd = s.boss.cfg.spd * s.boss.spdMul;
    if (bossSpd < u.cfg.spd) dmg *= 1 + traitSum(u.cfg, 'bonusVsSlower');
    if (s.boss.hp / s.boss.maxHp < 0.3) dmg *= 1 + traitSum(u.cfg, 'bonusVsLowHp');
    if (skill?.bonusVsState && s.boss.comboState === skill.bonusVsState) {
      dmg *= 1 + (skill.bonusPct ?? 0);
    }
    // 落地追击段命中时按敌种倍率放大（默认×3，巨躯2.0/飞行2.2，遗物可加成）
    const smashing = tag === 'smash' && s.boss.comboState === 'launch';
    const smashMul = smashMulOf(s);
    if (smashing) dmg *= smashMul;
    s.boss.hp = Math.max(0, s.boss.hp - dmg);
    recordHeroDmg(s, u.cfg.id, dmg);
    addLog(s, `${u.cfg.name} 使用 ${skill ? skill.name : '普攻'}，造成 ${Math.round(dmg)} 伤害${smashing ? `（×${smashMul}落地追击！）` : ''}`, 'player');
    // 特性：生命汲取（伤害的10%回复自身）
    const steal = traitSum(u.cfg, 'lifeStealPct');
    if (steal > 0 && u.hp < u.maxHp) {
      const heal = dmg * steal;
      u.hp = Math.min(u.maxHp, u.hp + heal);
      addLog(s, `${u.cfg.name} 汲取了 ${Math.round(heal)} 点生命`, 'player');
    }
    addBreakPower(s, power, isMagic);
    tryComboAdvance(s, tag, comboPower);
  }

  // 行动后槽值：普攻保留200，技能取迟滞值
  u.gauge = skill ? skill.delay : RULES.basicRetainGauge;
  if (skill && skill.cdTicks > 0) u.cooldowns[skill.id] = skill.cdTicks;
  s.activeUnitId = null;
  checkResult(s);
}

/** buff/heal类技能：不攻击Boss，只影响己方 */
function applySupport(s: BattleState, u: Unit, skill: SkillConfig): void {
  if (skill.kind === 'heal') {
    const targets = skill.healAll ? s.units.filter(x => x.alive) : [u];
    for (const t of targets) {
      t.hp = Math.min(t.maxHp, t.hp + t.maxHp * (skill.healPct ?? 0));
    }
    addLog(s, `${u.cfg.name} 使用 ${skill.name}，回复${skill.healAll ? '全队' : '自身'}HP`, 'player');
  } else {
    const buff = skill.selfBuff ?? skill.teamBuff;
    if (!buff) throw new Error(`buff技能缺少效果配置: ${skill.id}`);
    const targets = skill.selfBuff ? [u] : s.units.filter(x => x.alive && x.front);
    for (const t of targets) {
      t.buffs.push({
        atkPct: buff.atkPct ?? 0, defPct: buff.defPct ?? 0, resPct: buff.resPct ?? 0,
        until: s.tick + buff.duration, source: skill.id,
      });
    }
    addLog(s, `${u.cfg.name} 使用 ${skill.name}`, 'player');
  }
}

/**
 * 使用战斗道具：消耗本回合，行动者槽值重置为 itemRetainGauge（设计文档预留值）。
 * 效果：治疗药水（最低血前卫回35%）/ 复活熏香（复活一名阵亡者50%HP）/ 磨刀石（攻击+40% 20tick）。
 */
export function useItem(s: BattleState, unitId: string, itemId: string): void {
  const u = unitById(s, unitId);
  const count = s.items[itemId] ?? 0;
  if (count <= 0) throw new Error(`道具不足: ${itemId}`);
  const def = itemById(itemId);
  if (!def) throw new Error(`未知道具: ${itemId}`);

  if (itemId === 'potion') {
    const frontsAlive = s.units.filter(x => x.alive && x.front);
    const pool = frontsAlive.length > 0 ? frontsAlive : s.units.filter(x => x.alive);
    const t = [...pool].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (!t || t.hp >= t.maxHp) throw new Error('HP已满，无需治疗');
    const heal = t.maxHp * 0.35;
    t.hp = Math.min(t.maxHp, t.hp + heal);
    addLog(s, `${u.cfg.name} 使用「${def.name}」，${t.cfg.name} 回复 ${Math.round(heal)} HP`, 'player');
  } else if (itemId === 'incense') {
    const dead = s.units.find(x => !x.alive);
    if (!dead) throw new Error('没有阵亡的英雄');
    dead.alive = true;
    dead.hp = Math.round(dead.maxHp * 0.5);
    dead.front = false;
    dead.gauge = 0;
    dead.buffs = [];
    addLog(s, `${u.cfg.name} 使用「${def.name}」，${dead.cfg.name} 重新站起！`, 'player');
  } else if (itemId === 'whetstone') {
    u.buffs.push({ atkPct: 0.4, defPct: 0, resPct: 0, until: s.tick + 20, source: 'whetstone' });
    addLog(s, `「磨刀石」：${u.cfg.name} 攻击+40%（20tick）`, 'player');
  }

  s.items[itemId] = count - 1;
  if (s.items[itemId] <= 0) delete s.items[itemId];
  u.gauge = RULES.itemRetainGauge;
  s.activeUnitId = null;
  checkResult(s);
}

/**
 * 切换：占用本次行动。前卫保留300离场，后备沿用自身槽值入场，
 * 入场技自动触发（不吃迟滞）；满槽入场则立即接力行动（设计文档2.3）。
 */
export function doSwitch(s: BattleState, unitId: string): void {
  const front = unitById(s, unitId);
  const bench = benchOf(s, front);
  if (!bench || !bench.alive) throw new Error('后备不可用');
  if (s.tick < s.slotSwitchReadyAt[front.cfg.slot]) throw new Error('切换冷却中');

  front.front = false;
  front.gauge = RULES.switchRetainGauge;
  front.buffs = []; // 切换清除增益与减益（权衡点）
  bench.front = true;
  const swCd = Math.max(4, RULES.switchCooldown - s.mods.switchCdReduce);
  s.slotSwitchReadyAt[front.cfg.slot] = s.tick + swCd;
  addLog(s, `${front.cfg.name} ↔ ${bench.cfg.name} 切换！`, 'player');

  // 入场技：同一角色20tick内置冷却（法师入场技视为魔法攻击，可双倍破灵体盾）
  if (s.tick >= bench.entryReadyAt) {
    bench.entryReadyAt = s.tick + RULES.entryCooldown;
    const e = bench.cfg.entry;
    if (e.healPct) {
      for (const t of s.units.filter(x => x.alive)) {
        t.hp = Math.min(t.maxHp, t.hp + t.maxHp * e.healPct);
      }
      addLog(s, `${bench.cfg.name} 入场技「${e.name}」：全队回复`, 'player');
    } else if (e.power > 0) {
      const isMagicEntry = bench.cfg.id === 'mage';
      const ep = e.power * (1 + s.mods.entryPowerPct); // 遗物：入场技威力加成
      const baseStat = isMagicEntry ? bench.cfg.mag : bench.cfg.atk;
      const def = isMagicEntry ? s.boss.cfg.res : bossEffectiveDef(s);
      let dmg = baseStat * ep * (100 / (100 + def)) * bossDamageTakenMul(s);
      if (isMagicEntry) dmg *= 1 + s.mods.magicDmgPct;
      const smashing = e.tag === 'smash' && s.boss.comboState === 'launch';
      const finalDmg = dmg * (smashing ? smashMulOf(s) : 1);
      s.boss.hp = Math.max(0, s.boss.hp - finalDmg);
      recordHeroDmg(s, bench.cfg.id, finalDmg);
      addLog(s, `${bench.cfg.name} 入场技「${e.name}」造成 ${Math.round(finalDmg)} 伤害`, 'player');
      addBreakPower(s, ep, isMagicEntry);
      tryComboAdvance(s, e.tag, e.comboPower);
    }
  }

  // 接力：入场时满槽立即行动，否则时间继续流动
  s.activeUnitId = bench.gauge >= RULES.gaugeMax ? bench.cfg.id : null;
  checkResult(s);
}

/**
 * 消耗 1 枚连携点释放「星辉连携」：
 * - 不消耗当前回合（释放后当前行动者仍可继续出招/接四连）
 * - 对 Boss 造成高额星辉追击伤害并累积破防值
 * - 为行动者附加 15tick 攻击 +35% 强化；若 Boss 正处于破防/倒地/挑飞，则延长窗口 +6tick
 */
export function useComboBurst(s: BattleState, unitId: string): { dmg: number; extended: boolean } {
  if (s.result !== 'ongoing' || s.activeUnitId !== unitId) throw new Error('非当前行动单位');
  if (s.comboPoints < 1) throw new Error('连携点不足');
  const u = unitById(s, unitId);
  s.comboPoints -= 1;

  const baseStat = Math.max(effAtk(u, s.tick), u.cfg.mag);
  const def = Math.min(bossEffectiveDef(s), s.boss.cfg.res);
  const dmg = baseStat * 1.45 * (100 / (100 + def)) * bossDamageTakenMul(s) * (1 + s.mods.magicDmgPct);
  s.boss.hp = Math.max(0, s.boss.hp - dmg);
  recordHeroDmg(s, u.cfg.id, dmg);

  u.buffs.push({ atkPct: 0.35, defPct: 0, resPct: 0, until: s.tick + 15, source: 'comboBurst' });
  let cdReduced = false;
  if (s.mods.burstCdReset > 0) {
    for (const skId of Object.keys(u.cooldowns)) {
      if (u.cooldowns[skId] > 0) {
        u.cooldowns[skId] = Math.max(0, u.cooldowns[skId] - s.mods.burstCdReset);
        cdReduced = true;
      }
    }
  }
  let extended = false;
  if (s.boss.comboState === 'break' || s.boss.comboState === 'topple' || s.boss.comboState === 'launch') {
    s.boss.comboUntil += 6;
    extended = true;
  }
  addLog(
    s,
    `✦ ${u.cfg.name} 发动「星辉连携」造成 ${Math.round(dmg)} 伤害，攻击+35%${extended ? '，四连窗口+6t' : ''}${cdReduced ? `，技能冷却-${s.mods.burstCdReset}t` : ''}！`,
    'combo',
  );
  addBreakPower(s, 1.0, true);
  checkResult(s);
  return { dmg: Math.round(dmg), extended };
}