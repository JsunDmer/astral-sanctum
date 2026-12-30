/**
 * 战斗 HUD（HTML/CSS/SVG 覆盖层版 — 古典曜石金边雕花风）：
 * - 顶部横置 Boss 主状态轨（血条刻度 + 行动槽 + 预告红条 + 素质四连四段轨），彻底释放左侧 3D 视野
 * - 左上楼层/遗物按钮 + 快捷控制栏（自动/倍速/音效/暂停）+ 轻量化战报
 * - 右上真实像素头像行动顺序轴（支持悬停技能卡实时预览出招后的新落点！）
 * - 左下全队 3 前卫 + 配对后备常驻状态条（含 Boss 单体锁定红签 + 生效中 Buff 标签）
 * - 中下固定 5 卡槽技能/普攻/切人卡（冷却中灰显倒计时不跳位）+ 右下道具列与可主动触发的「星辉连携」按钮
 */
import { RULES, SKILLS, COMBO } from '../../../config/battle';
import { ITEMS } from '../../../config/items';
import { RELICS } from '../../../config/relics';
import { COMBO_NAMES, PROFILE_NAMES, type BattleState, type ComboTag, type Unit } from '../../battle/types';
import { ticksToReady } from '../../battle/atb';
import { benchOf, unitById } from '../../battle/state';
import { weakestFront } from '../../battle/engine';
import { breakPowerOf, isStageImmune, nextAdvanceableStage } from '../../battle/combo';
import { ICONS, itemIcon, skillIcon, type PortraitCache } from '../portraits';
import type { RunHud } from '../render';

export interface BattleHudOpts {
  hud?: RunHud;
  relicIds?: string[];
  autoBattle?: boolean;
  fastMode?: boolean;
  muted?: boolean;
  bgmVol?: number;
  sfxVol?: number;
  paused?: boolean;
  relicsOpen?: boolean;
  previewAction?: string | null;
  busy?: boolean;
}

const GEM: Record<ComboTag, string> = {
  none: '#454c5e',
  break: '#ff6b5e',
  topple: '#f0b84c',
  launch: '#42e2cc',
  smash: '#bf8cff',
};

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 计算战斗 HUD 状态签名：只在状态变化时重建 DOM，保留丝滑 CSS Hover 与动画 */
export function battleHudKey(s: BattleState, opts: BattleHudOpts = {}): string {
  const b = s.boss;
  const units = s.units.map(u => {
    const cds = u.cfg.skills.map(id => Math.ceil(u.cooldowns[id] ?? 0)).join('.');
    const bfs = u.buffs.filter(x => x.until > s.tick).map(x => `${x.source}:${Math.ceil(x.until - s.tick)}`).join('.');
    return `${u.cfg.id}:${Math.ceil(u.hp)}:${Math.round(u.gauge)}:${u.front ? 1 : 0}:${u.alive ? 1 : 0}:${cds}:${bfs}`;
  }).join('|');
  const items = ITEMS.map(it => `${it.id}:${s.items[it.id] ?? 0}`).join(',');
  return [
    s.tick, s.result, s.activeUnitId ?? '', s.comboPoints,
    Math.ceil(b.hp), Math.round(b.gauge), b.comboState, b.comboUntil,
    Math.round(b.accum.break), Math.round(b.accum.topple), Math.round(b.accum.launch), Math.round(b.accum.smash),
    b.frozen ? 1 : 0, b.nextSkillIdx, b.immuneUntil, b.exhaustUntil, b.defBuffUntil, b.spdMul.toFixed(1), b.phase ?? 1,
    s.slotSwitchReadyAt.map(t => Math.ceil(t)).join(','),
    s.log.length, opts.hud?.floor ?? 0, opts.hud?.relicCount ?? 0,
    opts.autoBattle ? 1 : 0, opts.fastMode ? 1 : 0, opts.muted ? 1 : 0,
    opts.paused ? 1 : 0, opts.relicsOpen ? 1 : 0, opts.busy ? 1 : 0,
    opts.previewAction ?? '',
    units, items,
  ].join('#');
}

/** 根据悬停指令计算行动者在出招后距离下次行动的预估 tick */
function previewNextTick(s: BattleState, u: Unit, action: string | null | undefined): { id: string; nextT: number; label: string } | null {
  if (!action || s.result !== 'ongoing') return null;
  let nextGauge: number = RULES.basicRetainGauge;
  let targetUnit = u;
  let label = '预计落点';

  if (action === 'battle:basic') {
    nextGauge = RULES.basicRetainGauge;
  } else if (action.startsWith('battle:skill:')) {
    const sk = SKILLS[action.slice(13)];
    if (!sk) return null;
    nextGauge = sk.delay;
  } else if (action === 'battle:switch') {
    const bench = benchOf(s, u);
    if (!bench || !bench.alive) return null;
    targetUnit = bench;
    nextGauge = bench.gauge;
    label = '切入后';
  } else if (action === 'battle:burst') {
    return { id: u.cfg.id, nextT: 0, label: '不耗回合' };
  } else {
    return null;
  }
  const spd = targetUnit.cfg.spd * (1 + s.mods.spdPct);
  const t = Math.max(0, (RULES.gaugeMax - nextGauge) / Math.max(1, spd));
  return { id: targetUnit.cfg.id, nextT: t, label };
}

/** 格式化角色当前生效中的 Buff 迷你标签 */
function formatUnitBuffs(u: Unit, tick: number): string {
  const active = u.buffs.filter(b => b.until > tick);
  if (active.length === 0) return '';
  const tags: string[] = [];
  for (const bf of active) {
    const left = Math.ceil(bf.until - tick);
    if (bf.atkPct > 0) tags.push(`<span class="b-buff-chip" style="color:var(--gold-hi)">攻+${Math.round(bf.atkPct * 100)}% ${left}t</span>`);
    if (bf.defPct > 0) tags.push(`<span class="b-buff-chip" style="color:var(--cyan)">防+${Math.round(bf.defPct * 100)}% ${left}t</span>`);
    if (bf.resPct > 0) tags.push(`<span class="b-buff-chip" style="color:var(--purple)">抗+${Math.round(bf.resPct * 100)}% ${left}t</span>`);
  }
  return tags.length > 0 ? `<div class="b-unit-buffs">${tags.slice(0, 3).join('')}</div>` : '';
}

/** 第 1 层首战「素质四连」轻引导提示 */
function floorOneGuideHtml(s: BattleState, floor?: number): string {
  if (floor !== 1 || s.result !== 'ongoing') return '';
  const st = s.boss.comboState;
  let text = '';
  let color = 'var(--gold-hi)';
  if (st === 'none') {
    text = '教学指引 ① 破防：任意攻击均会累积破防值，推荐使用艾伦「碎甲击 / 疾风斩」击破 Boss 防御';
    color = GEM.break;
  } else if (st === 'break') {
    text = '教学指引 ② 倒地：Boss 已破防！趁窗口使用格斗家·凛的「绊腿」将其击倒并冻结 Boss 行动槽';
    color = GEM.topple;
  } else if (st === 'topple') {
    text = '教学指引 ③ 挑飞：Boss 已倒地！趁窗口使用枪兵·凯的「升龙枪」将其挑飞至空中';
    color = GEM.launch;
  } else if (st === 'launch') {
    text = '教学指引 ④ 落地追击：Boss 已挑飞！按 [S] 切出重装兵·布隆触发「入场·盾击」，打出 ×300% 四连爆发！';
    color = GEM.smash;
  }
  return `<div class="b-guide-bar" style="border-color:${color};color:${color}">◆ ${text}</div>`;
}

export function renderBattleHudHtml(s: BattleState, portraits: PortraitCache, opts: BattleHudOpts = {}): string {
  const {
    hud, relicIds = [], autoBattle = false, fastMode = false, muted = false,
    bgmVol = 0.45, sfxVol = 0.75, paused = false, relicsOpen = false, previewAction = null, busy = false,
  } = opts;
  const b = s.boss;
  const bossId = b.cfg.id;
  const bossAvatar = portraits.enemies[bossId] ?? portraits.boss;
  const hpPct = Math.max(0, Math.min(100, (b.hp / b.maxHp) * 100));
  const atbPct = Math.max(0, Math.min(100, (Math.max(0, b.gauge) / RULES.gaugeMax) * 100));
  const frozen = b.frozen || b.hp <= 0;
  const bossReady = frozen ? '❄ 冻结' : `${ticksToReady(s, bossId).toFixed(1)}t`;

  // Boss 单体锁定目标
  const nextSk = b.cfg.skills[b.nextSkillIdx];
  const lockUnit = s.result === 'ongoing' && !frozen && b.gauge >= RULES.bossPreviewAt && nextSk?.target === 'single'
    ? weakestFront(s) ?? null
    : null;

  // 预告条
  let telegraphHtml = '';
  if (b.gauge >= RULES.bossPreviewAt && s.result === 'ongoing' && nextSk) {
    const tgt = nextSk.target === 'all'
      ? '全体攻击'
      : nextSk.target === 'self'
        ? '自身强化'
        : `锁定 ${lockUnit ? (lockUnit.cfg.name.split('·')[1] ?? lockUnit.cfg.name) : '单体'}`;
    telegraphHtml = `<div class="b-telegraph"><span>⚠ 即将发动：${esc(nextSk.name)}</span><span>${esc(tgt)} · ${bossReady}</span></div>`;
  }

  // 素质四连四段横轨
  const tags: ComboTag[] = ['break', 'topple', 'launch', 'smash'];
  const curIdx = tags.indexOf(b.comboState);
  const durations: Record<string, number> = {
    break: COMBO.breakDuration, topple: COMBO.toppleDuration, launch: COMBO.launchDuration,
  };
  const adv = nextAdvanceableStage(b);
  const comboStepsHtml = tags.map((t, i) => {
    const immune = isStageImmune(b.cfg, t);
    const reached = curIdx >= 0 && i <= curIdx;
    const current = i === curIdx;
    const next = t === adv && !current;
    let pct = 0;
    let meta = '';
    let barCol = GEM[t];
    if (immune) {
      meta = '免疫';
    } else if (current) {
      const left = Math.max(0, b.comboUntil - s.tick);
      pct = Math.min(100, (left / durations[t]) * 100);
      meta = `剩 ${left.toFixed(0)}t`;
    } else if (next) {
      const key = t as Exclude<ComboTag, 'none'>;
      const tough = b.cfg.toughness[key] * (s.tick < b.immuneUntil ? 1 + COMBO.immunityToughBonus : 1);
      pct = Math.min(100, (b.accum[key] / tough) * 100);
      meta = `${Math.round(b.accum[key])}/${Math.round(tough)}`;
    } else if (reached) {
      pct = 100;
      meta = '已达';
      barCol = 'rgba(232,188,102,0.45)';
    }
    const cls = `combo-step${current ? ' current' : ''}${next ? ' next' : ''}${immune ? ' immune' : ''}`;
    const gemBg = immune ? '#242936' : (reached || current ? GEM[t] : '#242936');
    const nameCol = current ? GEM[t] : next ? 'var(--ivory)' : 'var(--muted)';
    return `
      <div class="${cls}" style="color:${GEM[t]}">
        <div class="combo-step-head">
          <span class="left" style="color:${nameCol}">
            <i class="gem-dot${current ? ' glow' : ''}" style="background:${gemBg};color:${GEM[t]}"></i>
            ${COMBO_NAMES[t]}
          </span>
          <span class="meta">${meta}</span>
        </div>
        <div class="combo-bar"><i style="width:${pct.toFixed(1)}%;background:${barCol}"></i></div>
      </div>`;
  }).join('');

  // Boss 状态标签
  const chips: { text: string; color: string }[] = [];
  if (b.cfg.profile && b.cfg.profile !== 'normal') chips.push({ text: PROFILE_NAMES[b.cfg.profile], color: '#d8ae6e' });
  if (b.cfg.magicBreakOnly) chips.push({ text: '魔攻破防×2', color: '#8ad4ff' });
  for (const t of b.cfg.comboImmune ?? []) chips.push({ text: `${COMBO_NAMES[t]}免疫`, color: GEM[t] });
  if (b.comboState === 'break') chips.push({ text: `破防 防御-${Math.round(COMBO.breakDefDown * 100)}%`, color: GEM.break });
  if (b.comboState === 'topple' || b.comboState === 'launch') chips.push({ text: '受伤+20%', color: GEM.topple });
  if (b.comboState === 'launch') chips.push({ text: '受伤+50%', color: GEM.launch });
  if (b.frozen) chips.push({ text: '❄ 行动冻结', color: '#7ee8d8' });
  if (s.tick < b.immuneUntil) chips.push({ text: `连携免疫 ${Math.ceil(b.immuneUntil - s.tick)}t`, color: '#42e2cc' });
  if (s.tick < b.exhaustUntil) chips.push({ text: `力竭 防御-20% ${Math.ceil(b.exhaustUntil - s.tick)}t`, color: '#bf8cff' });
  if (s.tick < b.defBuffUntil) chips.push({ text: '架势 防御+20%', color: '#f0b84c' });
  if (b.phase === 2) chips.push({ text: '◆ 二阶段觉醒 · 攻+18%', color: '#ff5268' });
  if (b.spdMul > 1) chips.push({ text: `狂暴 ×${b.spdMul.toFixed(1)}`, color: '#ff6b5e' });
  else if (s.tick >= RULES.berserkAfter - 150) {
    chips.push({ text: `⏱ 距狂暴 ${Math.max(1, Math.ceil(RULES.berserkAfter - s.tick))}t`, color: '#f0b84c' });
  }
  const chipsHtml = chips.length > 0
    ? `<div class="b-chips">${chips.map(c => `<span class="chip" style="color:${c.color}">${esc(c.text)}</span>`).join('')}</div>`
    : '';

  // 左上层数签 + 战术控制条 + 轻量化战报
  const floorHtml = hud
    ? `<div class="octo-panel b-floor-pill">
         <span class="fl">第 ${hud.floor} / ${hud.total} 层</span>
         <button class="b-relic-btn" data-action="toggle:relics" title="点击查看已收集遗物">遗物 ×${hud.relicCount}</button>
       </div>`
    : '';
  const controlsHtml = `
    <div class="b-ctrl-row">
      <button class="b-ctrl-btn${autoBattle ? ' on' : ''}" data-action="toggle:auto" title="快捷键 F">${autoBattle ? '自动中' : '手动'}</button>
      <button class="b-ctrl-btn${fastMode ? ' on' : ''}" data-action="toggle:speed" title="快捷键 X">${fastMode ? '2×速' : '1×速'}</button>
      <button class="b-ctrl-btn${muted ? ' muted' : ''}" data-action="toggle:mute" title="快捷键 M">${muted ? '静音' : '音效'}</button>
      <button class="b-ctrl-btn" data-action="toggle:pause" title="快捷键 Esc">菜单</button>
    </div>`;

  const logLines = s.log.slice(-4);
  const logColors: Record<string, string> = {
    player: '#a8d4ff', boss: '#ffaaa6', combo: '#f5c767', system: '#c4cad8',
  };
  const logHtml = logLines.length > 0
    ? `<div class="b-log">${logLines.map((l, i) => {
        const op = (0.45 + 0.55 * ((i + 1) / logLines.length)).toFixed(2);
        return `<div class="b-log-line" style="color:${logColors[l.kind]};opacity:${op}">[${l.tick}] ${esc(l.text)}</div>`;
      }).join('')}</div>`
    : '';

  // 右上：真实像素头像行动顺序轴（支持悬停技能卡预测新落点）
  const activeUnit = s.activeUnitId ? unitById(s, s.activeUnitId) : null;
  const preview = activeUnit ? previewNextTick(s, activeUnit, previewAction) : null;
  const ids = [...s.units.filter(u => u.alive && u.front).map(u => u.cfg.id), bossId];
  const entries: { id: string; t: number; isPreview?: boolean; label?: string }[] = ids.map(id => ({
    id, t: ticksToReady(s, id),
  }));
  if (preview && preview.label !== '不耗回合') {
    entries.push({ id: preview.id, t: preview.nextT, isPreview: true, label: preview.label });
  }
  entries.sort((a, b2) => a.t - b2.t || (a.isPreview ? 1 : -1));

  const timelineHtml = entries.map((o, i) => {
    const isBoss = o.id === bossId;
    const active = i === 0 && !o.isPreview;
    const u = isBoss ? null : unitById(s, o.id);
    const av = isBoss ? bossAvatar : (portraits.chars[o.id] ?? '');
    const avArt = isBoss ? Boolean(portraits.hasEnemyArt[bossId]) : Boolean(portraits.hasArt[o.id]);
    const nm = isBoss ? b.cfg.name : (u!.cfg.name.split('·')[1] ?? u!.cfg.name);
    const tStr = isFinite(o.t) ? `${o.t.toFixed(1)}t` : '❄冻结';
    return `
      <div class="tl-item${active ? ' active' : ''}${isBoss ? ' boss' : ''}${o.isPreview ? ' preview' : ''}">
        <div class="tl-avatar"><img class="${avArt ? 'art-img' : 'pixel-img'}" src="${av}" alt=""></div>
        <div class="tl-info">
          <div class="tl-name" style="color:${o.isPreview ? 'var(--cyan)' : active ? 'var(--gold-hi)' : 'var(--ivory)'}">
            ${o.isPreview ? '▸ ' : ''}${esc(nm)}
          </div>
          <div class="tl-tick" style="color:${o.isPreview ? 'var(--cyan)' : isFinite(o.t) ? 'var(--slate)' : 'var(--cyan)'}">
            ${o.isPreview ? `${o.label} ${tStr}` : tStr}
          </div>
        </div>
      </div>`;
  }).join('');

  // 左下：全队 3 前卫 + 配对后备常驻状态栏（带 Boss 单体锁定预警与 Buff 显示）
  const frontUnits = [0, 1, 2]
    .map(slot => s.units.find(u => u.cfg.slot === slot && u.front))
    .filter((u): u is NonNullable<typeof u> => Boolean(u));
  const partyStripHtml = frontUnits.map(u => {
    const bench = benchOf(s, u);
    const acting = u.cfg.id === s.activeUnitId && s.result === 'ongoing';
    const isLocked = lockUnit?.cfg.id === u.cfg.id;
    const hpP = Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100));
    const atbP = Math.max(0, Math.min(100, (Math.max(0, u.gauge) / RULES.gaugeMax) * 100));
    const hpCol = hpP > 50 ? 'var(--green)' : hpP > 25 ? 'var(--gold)' : 'var(--red)';
    const shortName = u.cfg.name.split('·')[1] ?? u.cfg.name;
    const benchInfo = bench
      ? `<span class="b-unit-bench">备:${esc(bench.cfg.name.split('·')[1] ?? bench.cfg.name)} ${bench.alive ? Math.round((bench.hp / bench.maxHp) * 100) + '%' : '阵亡'}</span>`
      : '';
    const lockTag = isLocked ? `<span class="b-lock-tag">⚠ 锁定</span>` : '';
    const buffsHtml = formatUnitBuffs(u, s.tick);
    return `
      <div class="octo-panel b-unit-row${acting ? ' acting' : ''}${isLocked ? ' targeted' : ''}${!u.alive ? ' dead' : ''}">
        <div class="b-unit-av"><img class="${portraits.hasArt[u.cfg.id] ? 'art-img' : 'pixel-img'}" src="${portraits.chars[u.cfg.id] ?? ''}" alt=""></div>
        <div class="b-unit-meta">
          <div class="b-unit-top">
            <span style="color:${acting ? 'var(--gold-hi)' : 'var(--ivory)'}">${esc(shortName)} <small style="color:${u.cfg.color};font-weight:400">${esc(u.cfg.cls)}</small> ${lockTag}</span>
            ${benchInfo}
          </div>
          <div class="b-unit-bars">
            <div class="mini-bar"><i style="width:${hpP.toFixed(1)}%;background:${hpCol}"></i></div>
            <div class="mini-bar atb"><i style="width:${atbP.toFixed(1)}%;background:var(--gold)"></i></div>
          </div>
          <div class="b-unit-hp">
            <span>HP ${Math.ceil(u.hp)}/${u.maxHp}</span>
            <span style="color:${acting ? 'var(--gold-hi)' : 'var(--muted)'}">${acting ? '▶ 行动中' : (u.alive ? `${Math.round(atbP)}%` : '阵亡')}</span>
          </div>
          ${buffsHtml}
        </div>
      </div>`;
  }).join('');

  // 中下：固定 5 卡槽技能指令卡（冷却中灰显倒计时，不跳位）
  let commandsHtml = '';
  if (activeUnit && s.result === 'ongoing') {
    const u = activeUnit;
    const nextTag = nextAdvanceableStage(s.boss);
    const breakImmune = isStageImmune(s.boss.cfg, 'break');
    const magicOnlyBreak = Boolean(s.boss.cfg.magicBreakOnly);
    const breakT = s.boss.cfg.toughness.break * (s.tick < s.boss.immuneUntil ? 1 + COMBO.immunityToughBonus : 1);
    const effBp = (power: number, isMagic: boolean) => {
      if (magicOnlyBreak && !isMagic) return 0;
      const base = breakPowerOf(power);
      const mul = (magicOnlyBreak && isMagic ? 2 : 1) * (1 + s.mods.breakPowerPct + (isMagic ? s.mods.magicDmgPct * 0.5 : 0));
      return Math.round(base * mul);
    };
    const canShatter = (bp: number) => !breakImmune && s.boss.comboState === 'none' && bp > 0 && s.boss.accum.break + bp >= breakT;
    const bpActive = s.boss.comboState === 'none' && !breakImmune;

    const cardList: string[] = [];

    // 1) 普攻卡
    {
      const bp = effBp(u.cfg.basic.power, false);
      const shatter = canShatter(bp);
      const sub = bpActive
        ? (magicOnlyBreak ? '物理不破灵体盾' : `轻击 · 破防+${bp}`)
        : '快速轻击 · 保留行动槽';
      const tipHtml = `
        <div class="skill-tip">
          <div class="st-head"><span>普通攻击</span><span>威力 ×${u.cfg.basic.power} · 行动槽 +${RULES.basicRetainGauge}</span></div>
          <div class="st-desc">快速轻击 Boss，累积 ${bp} 点破防值，并保留 ${RULES.basicRetainGauge} 点行动槽加速下次出手。</div>
        </div>`;
      cardList.push(`
        <button class="skill-card${shatter ? ' highlight' : ''}" data-action="battle:basic" data-preview="battle:basic" ${busy ? 'disabled' : ''}>
          ${tipHtml}
          <div>
            <div class="skill-card-head"><span class="skill-icon">${ICONS.sword}</span><span class="hotkey">A</span></div>
            <div class="skill-name"><span>普攻</span></div>
            <div class="skill-sub">${esc(sub)}</div>
          </div>
          ${shatter ? `<div class="skill-hint">▶ 本击即可破防</div>` : ''}
        </button>`);
    }

    // 2) 固定 3 个技能卡槽（冷却中灰显剩余 tick，悬停浮现完整说明卡）
    u.cfg.skills.forEach((skillId, idx) => {
      const sk = SKILLS[skillId];
      const cd = Math.max(0, u.cooldowns[skillId] ?? 0);
      const onCd = cd > 0;
      const isAtk = sk.kind === 'phys' || sk.kind === 'magic';
      const bp = isAtk ? effBp(sk.power, sk.kind === 'magic') : 0;
      const stagePart = sk.tag !== 'none' ? `${COMBO_NAMES[sk.tag]}段${sk.comboPower}` : '';
      const sub = isAtk
        ? (bpActive && bp > 0
            ? `${stagePart ? `${stagePart} · ` : ''}${magicOnlyBreak ? '魔破+' : '破防+'}${bp}`
            : (stagePart || sk.desc.slice(0, 14)))
        : sk.desc.slice(0, 15);
      const tagMatch = !onCd && sk.tag === nextTag && sk.comboPower > 0;
      const shatter = !onCd && canShatter(bp);
      const hl = tagMatch || shatter;
      const gemHtml = sk.tag !== 'none'
        ? `<i class="gem-dot${hl ? ' glow' : ''}" style="background:${GEM[sk.tag]};color:${GEM[sk.tag]}"></i>`
        : '';
      const hintHtml = onCd
        ? `<div class="skill-cd-tag">冷却 ${Math.ceil(cd)}t</div>`
        : hl
          ? `<div class="skill-hint">${tagMatch ? '▶ 推进四重连携' : '▶ 本击即可破防'}</div>`
          : '';
      const metaParts: string[] = [];
      if (sk.power > 0) metaParts.push(`威力 ×${sk.power}`);
      if (sk.tag !== 'none') metaParts.push(`${COMBO_NAMES[sk.tag]}强度 ${sk.comboPower}`);
      if (sk.cdTicks > 0) metaParts.push(`冷却 ${sk.cdTicks}t`);
      if (sk.delay !== 0) metaParts.push(`行动槽 ${sk.delay > 0 ? '+' : ''}${sk.delay}`);
      const tipHtml = `
        <div class="skill-tip">
          <div class="st-head"><span>${esc(sk.name)}</span><span>${esc(metaParts.join(' · ') || '辅助技')}</span></div>
          <div class="st-desc">${esc(sk.desc)}${bp > 0 ? `（命中累积破防 +${bp}）` : ''}</div>
        </div>`;
      const actStr = `battle:skill:${skillId}`;
      cardList.push(`
        <button class="skill-card${hl ? ' highlight' : ''}${onCd ? ' cooldown' : ''}" data-action="${esc(actStr)}" data-preview="${esc(actStr)}" ${onCd || busy ? 'disabled' : ''}>
          ${tipHtml}
          <div>
            <div class="skill-card-head"><span class="skill-icon">${skillIcon(sk.kind)}</span><span class="hotkey">${idx + 1}</span></div>
            <div class="skill-name">${gemHtml}<span>${esc(sk.name)}</span></div>
            <div class="skill-sub">${esc(sub)}</div>
          </div>
          ${hintHtml}
        </button>`);
    });

    // 3) 切换后备卡槽（冷却或阵亡时灰显原因 + 悬停详情）
    {
      const bench = benchOf(s, u);
      const swCd = Math.max(0, s.slotSwitchReadyAt[u.cfg.slot] - s.tick);
      const deadBench = !bench || !bench.alive;
      const disabled = deadBench || swCd > 0 || busy;
      const e = bench?.cfg.entry;
      const bp = e && e.power > 0 ? breakPowerOf(e.power) : 0;
      const tagMatch = !disabled && Boolean(e && e.tag === nextTag);
      const shatter = !disabled && canShatter(bp);
      const hl = tagMatch || shatter;
      const label = bench ? `切换·${bench.cfg.name.split('·')[1] ?? bench.cfg.name}` : '无后备';
      const sub = deadBench
        ? '配对后备已阵亡'
        : `入场「${e!.name}」${bpActive && bp > 0 ? ` 破防+${bp}` : ''}`;
      const gemHtml = e && e.tag !== 'none'
        ? `<i class="gem-dot${hl ? ' glow' : ''}" style="background:${GEM[e.tag]};color:${GEM[e.tag]}"></i>`
        : '';
      const hintHtml = deadBench
        ? `<div class="skill-cd-tag">不可切换</div>`
        : swCd > 0
          ? `<div class="skill-cd-tag">冷却 ${Math.ceil(swCd)}t</div>`
          : hl
            ? `<div class="skill-hint">${tagMatch ? '▶ 推进四重连携' : '▶ 本击即可破防'}</div>`
            : '';
      const entryDesc = bench && e
        ? `离场者保留 ${RULES.switchRetainGauge} 行动槽并清除 Buff；${bench.cfg.name} 自动释放「${e.name}」${e.healPct ? `（全队回复 ${Math.round(e.healPct * 100)}% HP）` : `（威力 ×${e.power}${e.tag !== 'none' ? ` · ${COMBO_NAMES[e.tag]}段 ${e.comboPower}` : ''}）`}。若后备满槽则立即接力！`
        : '该槽位没有可用的后备英雄。';
      const tipHtml = `
        <div class="skill-tip">
          <div class="st-head"><span>${esc(label)}</span><span>槽位冷却 ${RULES.switchCooldown}t</span></div>
          <div class="st-desc">${esc(entryDesc)}</div>
        </div>`;
      cardList.push(`
        <button class="skill-card${hl ? ' highlight' : ''}${deadBench || swCd > 0 ? ' cooldown' : ''}" data-action="battle:switch" data-preview="battle:switch" ${disabled ? 'disabled' : ''}>
          ${tipHtml}
          <div>
            <div class="skill-card-head"><span class="skill-icon">${ICONS.swap}</span><span class="hotkey">S</span></div>
            <div class="skill-name">${gemHtml}<span>${esc(label)}</span></div>
            <div class="skill-sub">${esc(sub)}</div>
          </div>
          ${hintHtml}
        </button>`);
    }

    commandsHtml = `
      <div class="b-commands">
        <div class="b-turn-banner">
          <span>◆ ${esc(u.cfg.name)} 的回合</span>
          <span style="color:var(--slate);font-size:11px">${busy ? '招式演出中……' : '悬停预判行动轴 · 点击或按快捷键出手'}</span>
        </div>
        <div class="b-card-row">${cardList.join('')}</div>
      </div>`;
  } else {
    commandsHtml = `<div class="b-commands"></div>`;
  }

  // 右下：持有道具列 + 可主动发动的「星辉连携」按钮
  const owned = ITEMS.filter(it => (s.items[it.id] ?? 0) > 0);
  const itemsHtml = activeUnit && s.result === 'ongoing'
    ? owned.map((it, i) => `
        <button class="item-btn" data-action="battle:item:${esc(it.id)}" ${busy ? 'disabled' : ''}>
          <span class="ic">${itemIcon(it.id)}</span>
          <span style="flex:1">
            <div class="nm">${esc(it.name)}</div>
            <div class="ct">×${s.items[it.id]}</div>
          </span>
          <span class="hotkey">${4 + i}</span>
        </button>`).join('')
    : '';
  const cpGems = Array.from({ length: RULES.comboPointsMax }, (_, i) => {
    const lit = i < s.comboPoints;
    return `<i class="gem-dot${lit ? ' glow' : ''}" style="background:${lit ? GEM.smash : '#242936'};color:${GEM.smash}"></i>`;
  }).join('');
  const canBurst = s.comboPoints >= 1 && Boolean(activeUnit) && s.result === 'ongoing' && !busy;
  const burstBoxHtml = `
    <button class="octo-panel cp-box${canBurst ? ' ready' : ''}" data-action="battle:burst" data-preview="battle:burst" ${canBurst ? '' : 'disabled'}
      title="消耗 1 点连携：不耗回合释放星辉追击，行动者攻+35%，四连期间窗口+6t（快捷键 Q）">
      <div class="cp-top">
        <span class="lbl">${canBurst ? '✦ 星辉连携' : '连携点'}</span>
        <span class="cp-gems">${cpGems}</span>
      </div>
      <div class="cp-sub">${canBurst ? '<span class="hotkey">Q</span> 不耗回合 · 追击/延窗' : '完成四重连携可积攒'}</div>
    </button>`;

  // 已收集遗物速览浮层
  const relicsModalHtml = relicsOpen
    ? `<div class="modal-backdrop" data-action="toggle:relics">
         <div class="octo-panel ornate b-submodal" onclick="event.stopPropagation()">
           <h3>本轮圣遗物清单（${relicIds.length} 件）</h3>
           <div class="b-relic-list">
             ${relicIds.length === 0
               ? '<div style="color:var(--muted);text-align:center;padding:24px">尚未获得遗物，突破楼层或开启遗迹宝箱可收集</div>'
               : relicIds.map(id => {
                   const r = RELICS.find(x => x.id === id);
                   return `<div class="b-relic-item"><div class="rn">◆ ${esc(r?.name ?? id)}</div><div class="rd">${esc(r?.desc ?? '')}</div></div>`;
                 }).join('')}
           </div>
           <button class="octo-btn primary" style="margin-top:12px" data-action="toggle:relics"><span class="btn-title" style="font-size:14px">返回战斗</span></button>
         </div>
       </div>`
    : '';

  // 防误触暂停 / 确认放弃浮层（集成音乐与音效独立音量滑块）
  const bgmPct = Math.round(bgmVol * 100);
  const sfxPct = Math.round(sfxVol * 100);
  const pauseModalHtml = paused
    ? `<div class="modal-backdrop">
         <div class="octo-panel ornate b-submodal" style="width:450px;text-align:center">
           <h3>战斗暂停</h3>
           <p style="font-size:12px;color:var(--slate);margin:0 0 8px;line-height:1.6">
             四重连携：破防 → 倒地（冻结）→ 挑飞（易伤+50%）→ 落地追击（×300% + 1连携点）<br>
             快捷键：1/2/3 技能 · A 普攻 · S 切换 · Q 星辉连携 · F 自动 · X 倍速 · M 静音
           </p>
           <div class="vol-panel">
             <label class="vol-row">
               <span>背景音乐 BGM</span>
               <input type="range" min="0" max="100" value="${muted ? 0 : bgmPct}" data-vol="bgm">
               <b data-vol-val="bgm">${muted ? 0 : bgmPct}%</b>
             </label>
             <label class="vol-row">
               <span>战斗音效 SFX</span>
               <input type="range" min="0" max="100" value="${muted ? 0 : sfxPct}" data-vol="sfx">
               <b data-vol-val="sfx">${muted ? 0 : sfxPct}%</b>
             </label>
           </div>
           <div style="display:flex;flex-direction:column;gap:10px;margin-top:4px">
             <button class="octo-btn primary" data-action="toggle:pause"><span class="btn-title" style="font-size:15px">继续战斗</span></button>
             <button class="octo-btn danger" data-action="abandon:confirm"><span class="btn-title" style="font-size:14px">确认放弃本轮挑战</span><span class="btn-sub">将返回冒险者协会并清空本轮进度</span></button>
           </div>
         </div>
       </div>`
    : '';

  // 胜负缓冲横幅
  const resultHtml = s.result !== 'ongoing'
    ? `<div class="modal-backdrop" style="background:rgba(6,8,14,0.62);pointer-events:none">
         <div class="modal-title">
           <h2 style="font-size:60px;color:${s.result === 'win' ? 'var(--gold-hi)' : 'var(--red)'}">
             ${s.result === 'win' ? '勝 利' : '全 滅'}
           </h2>
           <p>正在结算战利品……</p>
         </div>
       </div>`
    : '';

  return `
    <div class="battle-hud">
      <div class="b-topleft">${floorHtml}${controlsHtml}${logHtml}</div>

      <div class="b-topcenter">
        <div class="octo-panel ornate b-boss-bar">
          <div class="b-boss-top">
            <div class="b-boss-avatar"><img class="${portraits.hasEnemyArt[bossId] ? 'art-img' : 'pixel-img'}" src="${bossAvatar}" alt=""></div>
            <div class="b-boss-main">
              <div class="b-boss-head">
                <div>
                  <span class="b-boss-name">${esc(b.cfg.name)}</span>
                  ${b.cfg.title ? `<span class="b-boss-title">· ${esc(b.cfg.title)}</span>` : ''}
                </div>
                <span class="b-boss-spd">速度 ${Math.round(b.cfg.spd * b.spdMul)}</span>
              </div>
              <div class="hp-row">
                <div class="hp-track"><div class="hp-fill" style="width:${hpPct.toFixed(1)}%"></div><div class="hp-ticks"></div></div>
                <span class="hp-num">${Math.ceil(b.hp)}/${b.maxHp}</span>
              </div>
              <div class="atb-row">
                <div class="atb-track">
                  <div class="atb-fill" style="width:${atbPct.toFixed(1)}%;background:${frozen ? 'var(--cyan)' : 'var(--gold)'}"></div>
                  <div class="atb-mark" style="left:${(RULES.bossPreviewAt / RULES.gaugeMax) * 100}%"></div>
                </div>
                <span class="atb-num" style="color:${frozen ? 'var(--cyan)' : 'var(--gold-hi)'}">${bossReady}</span>
              </div>
            </div>
          </div>
          ${telegraphHtml}
          <div class="b-combo-rail">${comboStepsHtml}</div>
          ${chipsHtml}
        </div>
        ${floorOneGuideHtml(s, hud?.floor)}
      </div>

      <div class="octo-panel b-timeline">
        <div class="b-timeline-title">行动顺序</div>
        ${timelineHtml}
      </div>

      <div class="b-bottom">
        <div class="b-party-strip">${partyStripHtml}</div>
        ${commandsHtml}
        <div class="b-right-tools">
          ${itemsHtml}
          ${burstBoxHtml}
        </div>
      </div>

      ${relicsModalHtml}
      ${pauseModalHtml}
      ${resultHtml}
    </div>`;
}
