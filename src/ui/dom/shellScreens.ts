/**
 * 全部外壳界面 + 局内覆盖层（HTML/CSS/SVG 古典曜石金边雕花版）：
 * 覆盖：标题 / 大厅 / 队伍编成 / 收藏图鉴(4页签) / 英雄档案 & Lv20转职 / 英雄招募 & 开卡 / 爬塔地图 / 遗迹商店 / 遗物奖励 / 结局结算。
 * 所有交互均通过 data-action 属性派发到 main.ts，保持 100% 既有逻辑与快捷键兼容。
 */
import { PARTY, SKILLS } from '../../../config/battle';
import { TOWER, TOWER_TOTAL, floorEnemy } from '../../../config/tower';
import { ENEMIES } from '../../../config/enemies';
import { RELICS, type RelicDef } from '../../../config/relics';
import { eventById } from '../../../config/events';
import { ITEMS } from '../../../config/items';
import { CLASSES, GROWTH_LABELS } from '../../../config/classes';
import { TRAIT_TIER_COLORS, TRAIT_TIER_NAMES } from '../../../config/traits';
import { COMBO_NAMES, PROFILE_NAMES, RARITY_NAMES, RARITY_COLORS, type ComboTag, type SkillConfig } from '../../battle/types';
import { traitsOf } from '../../battle/traits';
import { MILESTONES, starBonusMods, STAR_MAX, heroProgress, type MetaSave, type RunSummary } from '../../meta/save';
import { availableTransfers, heroLevel, leveledHero } from '../../meta/level';
import { transfersOf } from '../../../config/transfers';
import { GACHA, type PullResult } from '../../meta/gacha';
import { SHOP_HEAL_COST, SHOP_RELIC_COST, SHOP_REROLL_COST, type NodeKind, type RunState } from '../../run/run';
import type { CollectionTab } from '../../screens/collection';
import type { GachaView } from '../../screens/gacha';
import { ICONS, itemIcon, nodeIcon, skillIcon, type PortraitCache } from '../portraits';

const GEM: Record<ComboTag, string> = {
  none: '#454c5e', break: '#ff6b5e', topple: '#f0b84c', launch: '#42e2cc', smash: '#bf8cff',
};

const NODE_META: Record<NodeKind, { title: string; color: string; glow: string }> = {
  fight:    { title: '战 斗',     color: '#e8bc66', glow: 'rgba(232,188,102,0.34)' },
  elite:    { title: '精 英 战',  color: '#ff6b5e', glow: 'rgba(255,107,94,0.36)' },
  rest:     { title: '休 整',     color: '#6ee08a', glow: 'rgba(110,224,138,0.32)' },
  treasure: { title: '宝 箱',     color: '#bf8cff', glow: 'rgba(191,140,255,0.36)' },
  shop:     { title: '商 店',     color: '#f0b84c', glow: 'rgba(240,184,76,0.34)' },
  event:    { title: '圣 殿 奇 遇', color: '#42e2cc', glow: 'rgba(66,226,204,0.36)' },
  boss:     { title: '塔 顶 决 战', color: '#ff5c5c', glow: 'rgba(255,92,92,0.45)' },
};

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const starsHtml = (n: number, max = STAR_MAX): string =>
  `<span style="color:var(--gold-hi);letter-spacing:1px">${'★'.repeat(n)}<span style="opacity:0.28">${'☆'.repeat(Math.max(0, max - n))}</span></span>`;

function shellHeader(title: string, dust: number, backLabel?: string): string {
  const back = backLabel
    ? `<button class="back-btn" data-action="back">‹ ${esc(backLabel)} <span class="hotkey">Esc</span></button>`
    : `<div></div>`;
  return `
    <div class="shell-header">
      ${back}
      <div class="header-title">${esc(title)}</div>
      <div class="dust-badge">
        <i class="gem-dot glow" style="background:var(--gold);color:var(--gold)"></i>
        <span class="val">${dust}</span>
        <span class="lbl">星尘</span>
      </div>
    </div>`;
}

// ============================================================================
// 1. 标题页（中央敞开欣赏 3D 黄昏石殿与待机小队）
// ============================================================================
export function renderTitleDom(save: MetaSave, helpOpen: boolean, showcaseOpen = false): string {
  const helpModal = helpOpen ? `
    <div class="modal-backdrop" data-action="closeHelp">
      <div class="octo-panel ornate" style="width:660px;padding:28px 34px;text-align:center" data-action="closeHelp">
        <h2 style="margin:0 0 18px;font-size:24px;letter-spacing:6px;color:var(--gold-hi)">操作说明</h2>
        <div style="display:flex;flex-direction:column;gap:12px;text-align:left;font-size:14px;color:var(--ivory);line-height:1.6">
          <div><span class="hotkey">1</span> <span class="hotkey">2</span> <span class="hotkey">3</span> 释放技能 · <span class="hotkey">A</span> 普攻 · <span class="hotkey">S</span> 切换后备 · <span class="hotkey">Q</span> 星辉连携 · <span class="hotkey">4/5/6</span> 道具</div>
          <div><b style="color:var(--gold-hi)">四重连携：</b>任意攻击累积破防值 → 破防后依序衔接 <span style="color:#f0b84c">倒地</span> → <span style="color:#42e2cc">挑飞</span> → <span style="color:#bf8cff">落地追击</span> 触发高额爆发</div>
          <div><b style="color:var(--gold-hi)">星穹登塔：</b>每层选择前路（战斗 / 精英 / 休整 / 宝箱 / 商店），第 ${TOWER_TOTAL} 层穹顶决战</div>
          <div><b style="color:var(--gold-hi)">局外成长：</b>战斗获取经验与星尘，星辉祈愿提升星级，Lv20 解锁二选一转职</div>
          <div><span class="hotkey">Enter</span> 确认 · <span class="hotkey">Esc</span> 暂停/返回 · <span class="hotkey">F</span> 自动 · <span class="hotkey">X</span> 倍速 · <span class="hotkey">M</span> 静音</div>
        </div>
        <div style="margin-top:22px;font-size:12px;color:var(--gold);letter-spacing:2px">点击任意处或按任意键关闭</div>
      </div>
    </div>` : '';

  if (showcaseOpen) return `
    <div class="screen-layer showcase-screen">
      <div class="showcase-caption">
        <div class="eyebrow">BLENDER · REAL-TIME DIORAMA</div>
        <h2>星穹圣殿</h2>
        <p>暖砂岩遗迹 / 青铜星象仪 / 实时光影</p>
      </div>
      <div class="showcase-index"><span>MODEL STUDY</span><b>01</b><i></i><small>HAND-BUILT IN BLENDER</small></div>
      <button class="octo-btn showcase-exit" data-action="closeShowcase">
        <span class="btn-title">返回标题</span>
        <span class="btn-sub">Esc · 结束巡览</span>
      </button>
      <div class="shell-footer">电影巡航中 · 移动鼠标调整观察角度 · 全部建筑由 Blender 建模</div>
    </div>`;

  return `
    <div class="screen-layer title-screen">
      <div class="title-crest">
        <div class="eyebrow">HD-2D 四 重 连 携 · 圣 殿 登 塔 RPG</div>
        <h1>星穹圣殿</h1>
        <div class="sub-en">A S T R A L &nbsp; S A N C T U M</div>
        <div class="title-gems">
          <span class="line"></span>
          <i class="gem-dot glow" style="background:#ff6b5e;color:#ff6b5e"></i>
          <i class="gem-dot glow" style="background:#f0b84c;color:#f0b84c"></i>
          <i class="gem-dot glow" style="background:#42e2cc;color:#42e2cc"></i>
          <i class="gem-dot glow" style="background:#bf8cff;color:#bf8cff"></i>
          <span class="line"></span>
        </div>
      </div>

      <div class="title-actions">
        <div class="title-btn-row">
          <button class="octo-btn primary" data-action="enter">
            <span class="btn-title">进入游戏</span>
            <span class="btn-sub">按 Enter 启程冒险</span>
          </button>
          <button class="octo-btn" data-action="showcase">
            <span class="btn-title">3D 巡览</span>
            <span class="btn-sub">Blender 精制场景</span>
          </button>
          <button class="octo-btn" data-action="help">
            <span class="btn-title">操作说明</span>
            <span class="btn-sub">机制与快捷键一览</span>
          </button>
        </div>
        <div class="title-archive">
          <span>最佳到达 <b>第 ${save.bestFloor} 层</b></span>
          <span>登顶 <b>${save.clears} 次</b></span>
          <span>持有星尘 <b>${save.dust}</b></span>
        </div>
      </div>
      <div class="shell-footer">Enter 进入 · C 开启 3D 巡览 · 鼠标体验圣殿视差</div>
      ${helpModal}
    </div>`;
}

// ============================================================================
// 2. 冒险者协会大厅（左右分列玻璃抽屉，中央留白完整欣赏 3D 黄昏石殿）
// ============================================================================
export interface HubUiOpts {
  savedRun?: RunState | null;
  milestonesOpen?: boolean;
  audioOpen?: boolean;
  muted?: boolean;
  bgmVol?: number;
  sfxVol?: number;
}

export function renderHubDom(save: MetaSave, portraits: PortraitCache, opts: HubUiOpts = {}): string {
  const { savedRun = null, milestonesOpen = false, audioOpen = false, muted = false, bgmVol = 0.45, sfxVol = 0.75 } = opts;
  const bonus = starBonusMods(save);
  const bonusStr = bonus.hpPct > 0
    ? `全队 HP +${(bonus.hpPct * 100).toFixed(1)}% · 攻/魔 +${(bonus.atkPct * 100).toFixed(1)}%`
    : '暂无（招募重复英雄提升星级）';

  const rosterMini = save.partyOrder.slice(0, 6).map(id => `
    <div class="hub-mini-cell">
      <img class="${portraits.hasArt[id] ? 'art-img' : 'pixel-img'}" src="${portraits.chars[id] ?? ''}" alt="">
      <span>${save.stars[id] ?? 1}★</span>
    </div>`).join('');

  const mileDone = save.milestones?.length ?? 0;
  const mileTotal = Object.keys(MILESTONES).length;

  const towerCtaHtml = savedRun
    ? `<button class="octo-panel hub-nav-card cta" data-action="nav:resume">
         <span class="icon-box">${ICONS.tower}</span>
         <span class="txt">
           <div class="t">继续爬塔 · 第 ${savedRun.floor} 层</div>
           <div class="s">遗物 ×${savedRun.relics.length} · 金币 ${savedRun.gold}G · 断点续玩</div>
         </span>
         <span class="arr">›</span>
       </button>
       <button class="octo-btn" style="padding:7px 14px;align-self:flex-end" data-action="nav:tower">
         <span class="btn-title" style="font-size:12px;letter-spacing:2px">开启新一轮爬塔</span>
       </button>`
    : `<button class="octo-panel hub-nav-card cta" data-action="nav:tower">
         <span class="icon-box">${ICONS.tower}</span>
         <span class="txt">
           <div class="t">开始爬塔</div>
           <div class="s">踏入星穹圣殿 · 第 ${TOWER_TOTAL} 层穹顶决战</div>
         </span>
         <span class="arr">›</span>
       </button>`;

  const milestonesModal = milestonesOpen
    ? `<div class="modal-backdrop" data-action="toggle:milestones">
         <div class="octo-panel ornate b-submodal" style="width:460px" onclick="event.stopPropagation()">
           <h3>成长赏金里程碑（${mileDone} / ${mileTotal}）</h3>
           <div class="mile-list">
             ${Object.entries(MILESTONES).map(([id, m]) => {
               const got = (save.milestones ?? []).includes(id);
               return `
                 <div class="mile-row${got ? ' done' : ''}">
                   <div>
                     <div class="mt">${got ? '✓ ' : '◇ '}${esc(m.title)}</div>
                     <div class="ms">${got ? '已领取入账' : '达成条件后自动发放'}</div>
                   </div>
                   <span class="chip" style="color:${got ? 'var(--green)' : 'var(--gold-hi)'}">+${m.dust} 星尘</span>
                 </div>`;
             }).join('')}
           </div>
           <button class="octo-btn primary" style="margin-top:8px" data-action="toggle:milestones"><span class="btn-title" style="font-size:14px">关 闭</span></button>
         </div>
       </div>`
    : '';

  const bgmPct = Math.round(bgmVol * 100);
  const sfxPct = Math.round(sfxVol * 100);
  const audioModal = audioOpen
    ? `<div class="modal-backdrop" data-action="toggle:audio">
         <div class="octo-panel ornate b-submodal" style="width:420px;text-align:center" onclick="event.stopPropagation()">
           <h3>声音设置</h3>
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
           <button class="octo-btn primary" style="margin-top:8px" data-action="toggle:audio"><span class="btn-title" style="font-size:14px">完成</span></button>
         </div>
       </div>`
    : '';

  return `
    <div class="screen-layer">
      ${shellHeader('冒险者协会', save.dust, '标题')}
      <div class="hub-layout">
        <div class="octo-panel ornate hub-archive">
          <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:8px;border-bottom:1px solid var(--gold-line)">
            <h2 style="margin:0;border:none;padding:0">冒险档案</h2>
            <button class="b-ctrl-btn" data-action="toggle:audio">${muted ? '已静音' : '音量设置'}</button>
          </div>
          <div class="hub-dust-hero">
            <span style="font-size:12px;color:var(--slate);letter-spacing:2px">星尘储备</span>
            <span class="num">${save.dust}</span>
          </div>
          <div class="hub-stats-list">
            <div class="hub-stat-item"><div class="k">最佳到达</div><div class="v">第 ${save.bestFloor} 层</div></div>
            <div class="hub-stat-item"><div class="k">登顶次数</div><div class="v">${save.clears} 次</div></div>
            <div class="hub-stat-item"><div class="k">挑战次数</div><div class="v">${save.runs} 次</div></div>
            <button class="hub-stat-item clickable" data-action="toggle:milestones" title="点击查看成长赏金清单">
              <div class="k">成长赏金 ▸</div><div class="v" style="color:var(--gold-hi)">${mileDone} / ${mileTotal}</div>
            </button>
            <div class="hub-stat-item"><div class="k">遗物图鉴</div><div class="v">${save.relicsSeen.length} / ${RELICS.length}</div></div>
            <div class="hub-stat-item"><div class="k">敌种图鉴</div><div class="v">${save.enemiesSeen.length} / ${Object.keys(ENEMIES).length}</div></div>
          </div>
          <div class="hub-bonus">
            <div class="lbl">星辉加成（英雄星级）</div>
            <div class="val" style="color:${bonus.hpPct > 0 ? 'var(--cyan)' : 'var(--muted)'}">${bonusStr}</div>
            <div class="hub-roster-mini">${rosterMini}</div>
          </div>
        </div>

        <div class="hub-nav">
          ${towerCtaHtml}
          <button class="octo-panel ornate hub-nav-card" data-action="nav:party">
            <span class="icon-box" style="color:var(--gold-hi)">${ICONS.party}</span>
            <span class="txt">
              <div class="t">队伍编成</div>
              <div class="s">编排 3 前卫与 3 后备切入配对</div>
            </span>
            <span class="arr">›</span>
          </button>
          <button class="octo-panel ornate hub-nav-card" data-action="nav:collection">
            <span class="icon-box" style="color:var(--cyan)">${ICONS.book}</span>
            <span class="txt">
              <div class="t">收集图鉴</div>
              <div class="s">英雄档案 · Lv20 转职 · 遗物与敌种</div>
            </span>
            <span class="arr">›</span>
          </button>
          <button class="octo-panel ornate hub-nav-card" data-action="nav:gacha">
            <span class="icon-box" style="color:var(--purple)">${ICONS.star}</span>
            <span class="txt">
              <div class="t">英雄招募</div>
              <div class="s">消耗星尘祈愿 · 30 抽 SSR 保底</div>
            </span>
            <span class="arr">›</span>
          </button>
        </div>
      </div>
      <div class="shell-footer">Esc 返回标题 · 点击「成长赏金」查看星尘里程碑 · M 切换静音</div>
      ${milestonesModal}
      ${audioModal}
    </div>`;
}

// ============================================================================
// 3. 队伍编成（3 列 前卫 ↔ 后备 竖向配对，直观看清切换连携搭档）
// ============================================================================
export function renderPartyDom(save: MetaSave, portraits: PortraitCache, selected: string | null): string {
  const order = save.partyOrder;
  const card = (id: string, slot: number, isFront: boolean): string => {
    const cfg = leveledHero(id, save.levels, save.classes[id]);
    const lv = heroLevel(save.levels, id).lv;
    const tr = traitsOf(cfg);
    const isSel = selected === id;
    const skillsHtml = cfg.skills.map(sid => {
      const sk = SKILLS[sid];
      const gemHtml = sk.tag !== 'none'
        ? `<i class="gem-dot" style="width:8px;height:8px;background:${GEM[sk.tag]};color:${GEM[sk.tag]}"></i>`
        : `<i style="width:8px;display:inline-block"></i>`;
      const note = sk.tag !== 'none' ? `${COMBO_NAMES[sk.tag]}段 ${sk.comboPower}` : sk.desc.slice(0, 12);
      return `<div class="party-sk-line">${gemHtml}<span>${esc(sk.name)}</span><span class="desc">${esc(note)}</span></div>`;
    }).join('');
    const e = cfg.entry;
    const entryTag = e.tag !== 'none'
      ? `<span style="color:${GEM[e.tag]}">◆ ${COMBO_NAMES[e.tag]}段</span>`
      : `<span>普攻 ×${cfg.basic.power}</span>`;

    const hasArt = portraits.hasArt[id];
    const wmHtml = hasArt
      ? `<img class="party-watermark" src="${portraits.busts[id]}" alt="">`
      : '';

    return `
      <div class="octo-panel party-card${isFront ? '' : ' bench'}${isSel ? ' selected' : ''}" data-action="hero:${esc(id)}">
        ${wmHtml}
        <div style="position:relative;z-index:1">
          <div class="party-top">
            <div class="party-portrait"><img class="${hasArt ? 'art-img' : 'pixel-img'}" src="${portraits.chars[id] ?? ''}" alt=""></div>
            <div class="party-id">
              <div class="party-name-row">
                <span class="party-name">${esc(cfg.name)}</span>
                <span class="party-slot-tag" style="color:${isFront ? 'var(--gold)' : 'var(--cyan)'}">
                  ${isFront ? `前卫 #${slot + 1}` : `后备 #${slot + 1}`}
                </span>
              </div>
              <div class="party-sub">
                <span style="color:${cfg.color}">${esc(cfg.cls)}</span>
                <span style="font-family:var(--mono);color:var(--gold-hi)">Lv.${lv}</span>
                <span style="font-size:11px">${starsHtml(save.stars[id] ?? 1)}</span>
              </div>
              <div class="party-stats">
                <span>HP ${cfg.hp}</span><span>攻 ${cfg.atk}</span><span>魔 ${cfg.mag}</span>
                <span>防 ${cfg.def}</span><span>抗 ${cfg.res}</span><span>速 ${cfg.spd}</span>
              </div>
            </div>
          </div>
          <div class="party-skills">${skillsHtml}</div>
        </div>
        <div class="party-entry">
          <span>入场「${esc(e.name)}」${tr.length ? ` · <small style="color:${TRAIT_TIER_COLORS[tr[0].tier]}">◆${esc(tr[0].name)}</small>` : ''}</span>
          ${entryTag}
        </div>
      </div>`;
  };

  const cols = [0, 1, 2].map(slot => `
    <div class="party-col">
      <div class="party-col-head">
        <span>编队槽位 0${slot + 1}</span>
        <span style="color:var(--slate);font-size:10px">战中按 S 上下互换</span>
      </div>
      ${card(order[slot], slot, true)}
      ${card(order[slot + 3], slot, false)}
    </div>`).join('');

  const selName = selected ? PARTY[selected]?.name ?? '' : '';
  return `
    <div class="screen-layer">
      ${shellHeader('队伍编成', save.dust, '大厅')}
      <div class="party-wrap">
        <div class="party-grid">${cols}</div>
        <div class="octo-panel party-swap-bar">
          <span style="font-size:13px;color:${selected ? 'var(--gold-hi)' : 'var(--slate)'}">
            ${selected ? `◆ 已选中「${esc(selName)}」— 请点击另一名英雄互换站位` : '点击任意两名英雄即可互换站位（上排 3 人首发前卫，下排 3 人对应后备切入）'}
          </span>
          <button class="octo-btn" style="padding:7px 18px" data-action="party:reset">
            <span class="btn-title" style="font-size:13px">重置默认编队</span>
          </button>
        </div>
      </div>
      <div class="shell-footer">Esc 返回大厅 · 编队自动保存</div>
    </div>`;
}

// ============================================================================
// 4. 收藏图鉴（4 页签：英雄 / 职业 / 遗物 / 敌种）
// ============================================================================
export function renderCollectionDom(save: MetaSave, tab: CollectionTab, portraits: PortraitCache): string {
  const tabs: [CollectionTab, string][] = [
    ['heroes', '英 雄'], ['classes', '职 业'], ['relics', '遗 物'], ['enemies', '敌 种'],
  ];
  const tabHtml = tabs.map(([id, lbl]) =>
    `<button class="tab-btn${id === tab ? ' active' : ''}" data-action="tab:${id}">${lbl}</button>`
  ).join('');

  let body = '';
  if (tab === 'heroes') {
    body = `<div class="hero-gallery">${Object.keys(PARTY).map(id => {
      const cfg = leveledHero(id, save.levels, save.classes[id]);
      const lv = heroLevel(save.levels, id).lv;
      const sk1 = SKILLS[cfg.skills[0]], sk2 = SKILLS[cfg.skills[1]];
      const art = portraits.hasArt[id];
      return `
        <div class="octo-panel ornate hero-tile" data-action="heroinfo:${esc(id)}">
          <div class="hero-tile-bust"><img class="${art ? 'art-img' : 'pixel-img'}" src="${art ? portraits.busts[id] : (portraits.chars[id] ?? '')}" alt=""></div>
          <div style="font-size:15px;font-weight:700">${esc(cfg.name)}</div>
          <div style="font-size:11.5px;margin-top:3px">
            <span style="color:${cfg.color}">${esc(cfg.cls)}</span>
            <span style="color:${RARITY_COLORS[cfg.rarity]};font-weight:700"> · ${RARITY_NAMES[cfg.rarity]}</span>
          </div>
          <div style="margin:5px 0 4px;font-size:13px">${starsHtml(save.stars[id] ?? 1)}</div>
          <div style="font-family:var(--mono);font-size:10.5px;color:var(--slate)">Lv.${lv} · HP ${cfg.hp} · 速 ${cfg.spd}</div>
          <div style="font-size:10.5px;color:var(--muted);margin-top:5px">${esc(sk1.name)} · ${esc(sk2.name)}</div>
          <div style="margin-top:7px;font-size:11px;color:var(--gold)">点击查看档案 ›</div>
        </div>`;
    }).join('')}</div>`;
  } else if (tab === 'classes') {
    body = `<div class="class-grid">${CLASSES.map(c => {
      const hero = Object.values(PARTY).find(h => h.cls === c.id);
      const col = hero?.color ?? 'var(--gold)';
      const growthHtml = c.growth.map((g, gi) => `
        <div style="text-align:center">
          <div style="font-size:10px;color:var(--muted);margin-bottom:3px">${GROWTH_LABELS[gi]}</div>
          <div style="display:flex;justify-content:center;gap:2px">${Array.from({ length: 5 }, (_, d) =>
            `<i style="width:7px;height:6px;background:${d < g ? col : '#252a38'}"></i>`
          ).join('')}</div>
        </div>`).join('');
      return `
        <div class="octo-panel ornate" style="padding:16px 18px;cursor:${hero ? 'pointer' : 'default'}" ${hero ? `data-action="heroinfo:${esc(hero.id)}"` : ''}>
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
            <i class="gem-dot glow" style="background:${col};color:${col}"></i>
            <span style="font-size:18px;font-weight:700">${esc(c.name)}</span>
            <span class="chip" style="color:#d8ae6e">${esc(c.line)}</span>
          </div>
          <div style="display:flex;gap:6px;margin-bottom:12px">
            <span class="chip" style="color:var(--gold)">${esc(c.role)}</span>
            <span class="chip" style="color:var(--slate)">${esc(c.combat)}</span>
            <span class="chip" style="color:var(--muted)">武器 ${esc(c.weapon)}</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin-bottom:10px">${growthHtml}</div>
          <div style="font-size:12px;color:var(--slate);line-height:1.5;min-height:36px">${esc(c.desc)}</div>
          <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--gold-faint);display:flex;align-items:center;gap:10px">
            ${hero
              ? `<img class="${portraits.hasArt[hero.id] ? 'art-img' : 'pixel-img'}" style="width:38px;height:38px;border:1px solid var(--gold-line)" src="${portraits.chars[hero.id] ?? ''}" alt="">
                 <div>
                   <div style="font-size:13px;font-weight:700">${esc(hero.name)}</div>
                   <div style="font-size:11px;color:${save.classes[hero.id] ? 'var(--gold)' : 'var(--muted)'}">
                     ${save.classes[hero.id] ? `已转职 · ${esc(save.classes[hero.id])} · 查看档案 ›` : '点击查看英雄档案 ›'}
                   </div>
                 </div>`
              : `<span style="font-size:12px;color:var(--muted)">当前无人持有此职业</span>`}
          </div>
        </div>`;
    }).join('')}</div>`;
  } else if (tab === 'relics') {
    body = `<div class="relic-grid">${RELICS.map(r => {
      const seen = save.relicsSeen.includes(r.id);
      return `
        <div class="octo-panel" style="padding:16px 10px;text-align:center;opacity:${seen ? 1 : 0.55};display:flex;flex-direction:column;align-items:center;justify-content:space-between;min-height:185px">
          <div style="width:38px;height:38px;padding:7px;border:1px solid ${seen ? 'var(--gold)' : 'rgba(255,255,255,0.12)'};color:${seen ? 'var(--gold-hi)' : 'var(--muted)'};background:rgba(8,10,16,0.7)">${ICONS.relic}</div>
          <div style="font-size:14px;font-weight:700;margin-top:10px;color:${seen ? 'var(--ivory)' : 'var(--muted)'}">${seen ? esc(r.name) : '？？？'}</div>
          <div style="font-size:11px;color:${seen ? 'var(--slate)' : 'var(--muted)'};line-height:1.45;margin-top:6px">${seen ? esc(r.desc) : '爬塔中拾取解锁'}</div>
          <div style="font-family:var(--mono);font-size:10px;color:${seen ? 'var(--gold)' : 'var(--muted)'};margin-top:8px">${seen ? '◆ 已收录' : '未获得'}</div>
        </div>`;
    }).join('')}</div>`;
  } else {
    body = `<div class="enemy-grid">${Object.keys(ENEMIES).map(id => {
      const cfg = ENEMIES[id];
      const seen = save.enemiesSeen.includes(id);
      if (!seen) {
        return `
          <div class="octo-panel enemy-card locked">
            <div class="enemy-card-art locked-art"><span>？</span></div>
            <div style="padding:10px 12px;text-align:center">
              <div style="font-size:15px;font-weight:700;color:var(--muted);letter-spacing:3px">？？？</div>
              <div style="font-size:10.5px;color:var(--muted);margin-top:4px">尚未遭遇 · 抵达对应楼层解锁</div>
            </div>
          </div>`;
      }
      const hasArt = Boolean(portraits.hasEnemyArt[id]);
      const artSrc = hasArt ? portraits.enemyBusts[id] : (portraits.enemies[id] ?? portraits.boss);
      const toughStr = (['break', 'topple', 'launch', 'smash'] as const)
        .map(t => `${COMBO_NAMES[t]}${cfg.toughness[t]}`).join(' · ');
      return `
        <div class="octo-panel ornate enemy-card" style="border-color:${cfg.color}">
          <div class="enemy-card-art">
            <img class="${hasArt ? 'art-img' : 'pixel-img'}" src="${artSrc}" alt="">
            <div class="enemy-card-cap">
              <div class="ec-name">${esc(cfg.name)}</div>
              ${cfg.title ? `<div class="ec-title">${esc(cfg.title)}</div>` : ''}
            </div>
          </div>
          <div class="enemy-card-body">
            <div style="display:flex;flex-wrap:wrap;gap:4px">
              ${cfg.profile ? `<span class="chip" style="color:#d8ae6e">${PROFILE_NAMES[cfg.profile]}</span>` : ''}
              ${cfg.magicBreakOnly ? `<span class="chip" style="color:#8ad4ff">魔攻破防×2</span>` : ''}
              ${(cfg.comboImmune ?? []).map(t => `<span class="chip" style="color:${GEM[t]}">${COMBO_NAMES[t]}免疫</span>`).join('')}
              ${(cfg.smashMul ?? 0) > 0 ? `<span class="chip" style="color:var(--purple)">追击×${cfg.smashMul}</span>` : ''}
            </div>
            <div class="ec-stats">HP ${cfg.hp} · 攻 ${cfg.atk} · 防 ${cfg.def} · 速 ${cfg.spd}</div>
            <div class="ec-meta">技能：${esc(cfg.skills.map(s => s.name).join(' / '))}</div>
            <div class="ec-meta">韧性：${toughStr}</div>
          </div>
        </div>`;
    }).join('')}</div>`;
  }

  return `
    <div class="screen-layer">
      ${shellHeader('收集图鉴', save.dust, '大厅')}
      <div class="tab-bar">${tabHtml}</div>
      <div class="col-body">${body}</div>
      <div class="shell-footer">Esc 返回大厅 · 点击页签切换 · 点击英雄/职业卡查看详细档案</div>
    </div>`;
}

// ============================================================================
// 5. 英雄档案详情 + Lv20 转职抉择浮层
// ============================================================================
function skillMeta(sk: SkillConfig): string {
  const parts: string[] = [];
  if (sk.power > 0) parts.push(`威力 ×${sk.power}`);
  if (sk.cdTicks > 0) parts.push(`冷却 ${sk.cdTicks}t`);
  if (sk.delay !== 0) parts.push(`行动槽 ${sk.delay > 0 ? '+' : ''}${sk.delay}`);
  if (sk.healPct) parts.push(`回复 ${Math.round(sk.healPct * 100)}%${sk.healAll ? '（全队）' : ''}`);
  return parts.join(' · ');
}

export function renderHeroDetailDom(
  save: MetaSave, heroId: string, portraits: PortraitCache, transferOpen: boolean,
): string {
  const cfg = leveledHero(heroId, save.levels, save.classes[heroId]);
  const prog = heroProgress(save, heroId);
  const gain = heroLevel(save.levels, heroId).gain;
  const ids = Object.keys(PARTY);
  const idx = ids.indexOf(heroId);
  const extra = Math.max(0, (save.stars[heroId] ?? 1) - 1);
  const xpPct = prog.need > 0 ? Math.min(100, (prog.xp / prog.need) * 100) : 100;

  const stats: [string, number, number, number][] = [
    ['生命 HP', cfg.hp, gain.hp, 2600],
    ['物理攻击', cfg.atk, gain.atk, 220],
    ['魔法魔力', cfg.mag, gain.mag, 220],
    ['物理防御', cfg.def, gain.def, 80],
    ['魔法抗性', cfg.res, gain.res, 80],
    ['行动速度', cfg.spd, gain.spd, 150],
  ];
  const statBarsHtml = stats.map(([lbl, v, g, maxV]) => `
    <div class="stat-bar-cell">
      <div class="stat-bar-head">
        <span style="color:var(--slate)">${lbl}</span>
        <span style="font-family:var(--mono);font-weight:700">${v}${g > 0 ? ` <small style="color:var(--green)">+${g}</small>` : ''}</span>
      </div>
      <div class="stat-bar-track"><i style="width:${Math.min(100, (v / maxV) * 100).toFixed(1)}%"></i></div>
    </div>`).join('');

  const traitsHtml = traitsOf(cfg).map(t => `
    <div style="display:flex;align-items:center;gap:10px;padding:6px 10px;background:rgba(8,10,16,0.55);border:1px solid rgba(255,255,255,0.06)">
      <i class="gem-dot${t.tier === 'legend' ? ' glow' : ''}" style="background:${TRAIT_TIER_COLORS[t.tier]};color:${TRAIT_TIER_COLORS[t.tier]}"></i>
      <span style="font-size:13px;font-weight:700">${esc(t.name)}</span>
      <span class="chip" style="color:${TRAIT_TIER_COLORS[t.tier]}">${TRAIT_TIER_NAMES[t.tier]}</span>
      <span style="font-size:12px;color:var(--slate);margin-left:auto">${esc(t.desc)}</span>
    </div>`).join('');

  const skillsHtml = cfg.skills.map(sid => {
    const sk = SKILLS[sid];
    const lit = sk.tag !== 'none';
    return `
      <div style="display:flex;align-items:flex-start;gap:12px;padding:8px 10px;background:rgba(8,10,16,0.52);border:1px solid var(--gold-faint)">
        <span class="skill-icon" style="width:30px;height:30px;margin-top:2px">${skillIcon(sk.kind)}</span>
        <div style="flex:1">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-size:15px;font-weight:700">${esc(sk.name)}</span>
            ${lit ? `<span class="chip" style="color:${GEM[sk.tag]}">${COMBO_NAMES[sk.tag]}段</span>` : ''}
            ${sk.bonusVsState ? `<span class="chip" style="color:#d8ae6e">克${COMBO_NAMES[sk.bonusVsState]}</span>` : ''}
            <span style="margin-left:auto;font-family:var(--mono);font-size:11px;color:var(--muted)">${esc(skillMeta(sk))}</span>
          </div>
          <div style="font-size:12px;color:var(--slate);margin-top:3px">${esc(sk.desc)}</div>
        </div>
      </div>`;
  }).join('');

  const e = cfg.entry;
  const em: string[] = [];
  if (e.power > 0) em.push(`威力 ×${e.power}`);
  if (e.comboPower > 0) em.push(`连携 P${e.comboPower}`);
  if (e.healPct) em.push(`全队回复 ${Math.round(e.healPct * 100)}%`);

  const canTransfer = availableTransfers(save.levels, save.classes, heroId).length > 0;
  const transferFoot = canTransfer
    ? `<button class="octo-btn primary" style="padding:8px 20px" data-action="transfer"><span class="btn-title" style="font-size:14px">Lv20 转职抉择</span></button>`
    : (save.classes[heroId] ? `<span class="chip" style="color:var(--gold-hi)">◆ 已转职 · ${esc(save.classes[heroId])}</span>` : '');

  // 转职抉择弹窗
  let transferModal = '';
  if (transferOpen) {
    const opts = transfersOf(heroId);
    const cards = opts.map(opt => {
      const sig = SKILLS[opt.signature];
      const MOD_LABELS: [keyof typeof opt.mods, string][] = [
        ['atkPct', '攻'], ['magPct', '魔'], ['spdPct', '速'], ['hpPct', '体'], ['defPct', '防'], ['resPct', '抗'],
      ];
      const modStr = MOD_LABELS.filter(([k]) => opt.mods[k])
        .map(([k, lbl]) => `${lbl}${(opt.mods[k] ?? 0) > 0 ? '+' : ''}${Math.round((opt.mods[k] ?? 0) * 100)}%`).join('  ');
      const gRow = opt.growth.map((g, gi) => `
        <div style="text-align:center">
          <div style="font-size:10px;color:var(--muted)">${GROWTH_LABELS[gi]}</div>
          <div style="display:flex;justify-content:center;gap:2px;margin-top:3px">${Array.from({ length: 5 }, (_, d) =>
            `<i style="width:7px;height:6px;background:${d < g ? 'var(--gold)' : '#252a38'}"></i>`
          ).join('')}</div>
        </div>`).join('');
      return `
        <div class="octo-panel ornate" style="width:450px;padding:22px 24px;cursor:pointer;display:flex;flex-direction:column;gap:12px" data-action="tclass:${esc(opt.id)}">
          <div style="text-align:center">
            <div style="font-size:24px;font-weight:700;color:var(--gold-hi)">${esc(opt.name)}</div>
            <div style="display:flex;justify-content:center;gap:8px;margin-top:6px">
              <span class="chip" style="color:#d8ae6e">${esc(opt.line)}</span>
              <span class="chip" style="color:var(--gold)">${esc(opt.role)}</span>
            </div>
            <div style="font-size:12px;color:var(--slate);margin-top:8px">${esc(opt.desc)}</div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px">${gRow}</div>
          <div style="text-align:center;font-family:var(--mono);font-size:11px;color:var(--cyan)">属性重分配 · ${modStr}</div>
          <div style="padding-top:10px;border-top:1px solid var(--gold-line)">
            <div style="display:flex;align-items:center;justify-content:space-between">
              <span style="font-size:12px;color:var(--gold);letter-spacing:2px">标志技</span>
              <span style="font-size:15px;font-weight:700">${esc(sig.name)}</span>
            </div>
            <div style="font-size:12px;color:var(--slate);margin-top:4px">${esc(sig.desc)}</div>
            <div style="font-family:var(--mono);font-size:11px;color:var(--muted);margin-top:4px">${esc(skillMeta(sig))}</div>
          </div>
          <div style="text-align:center;font-size:12px;color:var(--gold-hi);margin-top:4px">▶ 点击确认此转职路线</div>
        </div>`;
    }).join('');
    transferModal = `
      <div class="modal-backdrop">
        <div class="modal-title">
          <h2>转职抉择</h2>
          <p>Lv20 达成 · 请选择最上级职业路线（确认后不可更改）</p>
        </div>
        <div style="display:flex;gap:24px">${cards}</div>
        <button class="octo-btn" data-action="tclose"><span class="btn-title" style="font-size:14px">取 消</span></button>
      </div>`;
  }

  return `
    <div class="screen-layer">
      ${shellHeader('英雄档案', save.dust, '图鉴')}
      <button class="octo-panel hero-nav-arrow left" data-action="prev">‹</button>
      <button class="octo-panel hero-nav-arrow right" data-action="next">›</button>

      <div class="hero-detail-wrap">
        <div class="octo-panel ornate" style="padding:14px 18px;display:flex;flex-direction:column;align-items:center;text-align:center">
          <div class="hero-detail-bust" style="border-color:${cfg.color}88">
            <img class="${portraits.hasArt[heroId] ? 'art-img' : 'pixel-img'}" src="${portraits.hasArt[heroId] ? portraits.busts[heroId] : (portraits.chars[heroId] ?? '')}" alt="">
          </div>
          <div style="font-size:24px;font-weight:700;margin-top:10px">${esc(cfg.name)}</div>
          <div style="display:flex;align-items:center;gap:10px;margin-top:5px;font-size:13px">
            <span style="color:${cfg.color};font-weight:700">${esc(cfg.cls)}</span>
            <span style="font-family:var(--mono);color:var(--gold-hi);font-weight:700">Lv.${prog.lv}</span>
            <span class="chip" style="color:${RARITY_COLORS[cfg.rarity]}">${RARITY_NAMES[cfg.rarity]}</span>
            <span class="chip" style="color:#d8ae6e">${esc(cfg.role)}</span>
          </div>
          <div style="margin-top:10px;font-size:18px">${starsHtml(save.stars[heroId] ?? 1)}</div>
          <div style="font-family:var(--mono);font-size:11px;color:${extra > 0 ? 'var(--gold)' : 'var(--muted)'};margin-top:3px">
            ${extra > 0 ? `星辉加成 全队 HP+${(extra * 1.5).toFixed(1)}% · 攻+${(extra * 1.0).toFixed(1)}%` : '尚未升星 · 招募重复英雄可升至 5★'}
          </div>
          <div style="width:100%;margin-top:12px">
            <div style="display:flex;justify-content:space-between;font-family:var(--mono);font-size:10px;color:var(--slate);margin-bottom:4px">
              <span>经验进度</span>
              <span>${prog.need === 0 ? '已满级' : `${prog.xp} / ${prog.need}`}</span>
            </div>
            <div class="stat-bar-track"><i style="width:${xpPct.toFixed(1)}%"></i></div>
          </div>
          <p style="font-size:12px;color:var(--slate);line-height:1.65;margin:14px 0 0">${esc(cfg.lore)}</p>
          <div style="margin-top:auto;font-family:var(--mono);font-size:11px;color:var(--muted)">${idx + 1} / ${ids.length}</div>
        </div>

        <div class="octo-panel ornate" style="padding:18px 22px;display:flex;flex-direction:column;gap:12px">
          <div>
            <div style="font-size:13px;color:var(--gold);letter-spacing:3px;margin-bottom:8px">六维属性</div>
            <div class="stat-bar-grid">${statBarsHtml}</div>
          </div>
          <div>
            <div style="font-size:13px;color:var(--gold);letter-spacing:3px;margin-bottom:6px">被动特性</div>
            <div style="display:flex;flex-direction:column;gap:6px">${traitsHtml}</div>
          </div>
          <div style="flex:1">
            <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px">
              <span style="font-size:13px;color:var(--gold);letter-spacing:3px">战斗技能</span>
              <span style="font-size:11px;color:var(--muted)">行动槽负数 = 下次行动更晚</span>
            </div>
            <div style="display:flex;flex-direction:column;gap:7px">${skillsHtml}</div>
          </div>
          <div style="padding-top:10px;border-top:1px solid var(--gold-line);display:flex;align-items:center;justify-content:space-between">
            <div style="display:flex;align-items:center;gap:10px">
              <span style="font-size:12px;color:var(--gold);letter-spacing:2px">入场技</span>
              <span style="font-size:14px;font-weight:700">${esc(e.name)}</span>
              ${e.tag !== 'none' ? `<span class="chip" style="color:${GEM[e.tag]}">${COMBO_NAMES[e.tag]}段</span>` : ''}
              <span style="font-family:var(--mono);font-size:11px;color:var(--slate)">${em.join(' · ')}</span>
            </div>
            ${transferFoot}
          </div>
        </div>
      </div>

      <div class="shell-footer">← / → 切换英雄 · Esc 返回图鉴</div>
      ${transferModal}
    </div>`;
}

// ============================================================================
// 6. 英雄招募（星辉祈愿 + 稀有度光环开卡浮层）
// ============================================================================
export function renderGachaDom(save: MetaSave, view: GachaView, portraits: PortraitCache): string {
  const ids = Object.keys(PARTY);
  const can1 = save.dust >= GACHA.singleCost;
  const can10 = save.dust >= GACHA.tenCost;

  const rosterCards = ids.map(id => {
    const cfg = PARTY[id];
    const st = save.stars[id] ?? 1;
    return `
      <div class="octo-panel" style="padding:10px 12px;display:flex;flex-direction:column;gap:6px">
        <div style="display:flex;align-items:center;gap:8px">
          <img class="${portraits.hasArt[id] ? 'art-img' : 'pixel-img'}" style="width:38px;height:38px;border:1px solid ${cfg.color};background:rgba(8,10,16,0.8)" src="${portraits.chars[id] ?? ''}" alt="">
          <div style="min-width:0;flex:1">
            <div style="display:flex;justify-content:space-between;align-items:baseline">
              <span style="font-size:14px;font-weight:700">${esc(cfg.name.split('·')[1] ?? cfg.name)}</span>
              <span style="font-family:var(--mono);font-size:10px;font-weight:700;color:${RARITY_COLORS[cfg.rarity]}">${cfg.rarity}</span>
            </div>
            <div style="font-size:11px;color:var(--muted)">${esc(cfg.cls)}</div>
          </div>
        </div>
        <div style="font-size:13px">${starsHtml(st)}</div>
        <div style="font-family:var(--mono);font-size:10px;color:${st >= STAR_MAX ? 'var(--gold-hi)' : 'var(--muted)'}">
          ${st >= STAR_MAX ? '★ MAX 满星' : `距满星还差 ${STAR_MAX - st} 星`}
        </div>
      </div>`;
  }).join('');

  let revealModal = '';
  if (view.results) {
    const rs: PullResult[] = view.results;
    const single = rs.length === 1;
    const cards = rs.map((r, i) => {
      const rCol = RARITY_COLORS[r.rarity];
      const delay = view.skipped ? 0 : i * 0.08;
      return `
        <div class="octo-panel gacha-card" style="width:${single ? 248 : 178}px;border-color:${rCol};box-shadow:0 0 22px ${rCol}44;animation-delay:${delay}s">
          <span class="chip" style="color:${rCol};margin-bottom:8px">${RARITY_NAMES[r.rarity]} · ${r.rarity}</span>
          <div class="gacha-card-bust" style="width:${single ? 176 : 124}px;height:${single ? 228 : 154}px;border-color:${rCol}88">
            <img class="${portraits.hasArt[r.heroId] ? 'art-img' : 'pixel-img'}" src="${portraits.hasArt[r.heroId] ? portraits.busts[r.heroId] : (portraits.chars[r.heroId] ?? '')}" alt="">
          </div>
          <div style="font-size:${single ? 19 : 13.5}px;font-weight:700;margin-top:8px">${esc(r.name)}</div>
          <div style="font-size:11px;color:${r.color};margin-top:2px">${esc(r.cls)}</div>
          <div style="margin:6px 0;font-size:${single ? 18 : 13}px">${starsHtml(r.starAfter)}</div>
          <div style="font-family:var(--mono);font-size:11px;color:${r.overflow ? 'var(--slate)' : 'var(--gold-hi)'}">
            ${r.overflow ? `满星返还 +${GACHA.overflowDust} 星尘` : `★ +1 → ${r.starAfter} 星`}
          </div>
        </div>`;
    }).join('');
    revealModal = `
      <div class="modal-backdrop">
        <div class="modal-title">
          <h2>招募结果</h2>
          <p>星辉降临 · 英雄已自动纳入冒险档案</p>
        </div>
        <div class="gacha-reveal-grid" style="grid-template-columns:repeat(${single ? 1 : 5}, auto)">${cards}</div>
        <button class="octo-btn primary" style="min-width:200px" data-action="close">
          <span class="btn-title" style="font-size:16px">收入囊中</span>
        </button>
      </div>`;
  }

  return `
    <div class="screen-layer">
      ${shellHeader('英雄招募', save.dust, '大厅')}
      <div class="gacha-wrap">
        <div class="octo-panel ornate gacha-banner">
          <div style="font-size:11px;letter-spacing:5px;color:var(--gold)">STARLIGHT SUMMON</div>
          <h2 style="margin:4px 0 6px;font-size:34px;letter-spacing:8px;color:var(--gold-hi)">星 辉 祈 愿</h2>
          <p style="margin:0;font-size:13px;color:var(--slate)">从六位传奇冒险者中汲取星辉 · 重复获得提升星级（最高 5★，每星全队 HP+1.5% 攻+1%）</p>
          <div class="gacha-bust-row">
            ${ids.map(id => `<div class="gacha-mini-bust"><img class="${portraits.hasArt[id] ? 'art-img' : 'pixel-img'}" src="${portraits.hasArt[id] ? portraits.busts[id] : (portraits.chars[id] ?? '')}" alt=""></div>`).join('')}
          </div>
          <div style="margin-top:10px;font-size:11px;color:var(--muted)">
            概率公示：普通 40% · 稀有 40% · 超稀有 15% · 传说 5% · 十连必出 SR 以上 · 满星返还 ${GACHA.overflowDust} 星尘
          </div>
          <div class="pity-bar-wrap">
            <span>SSR 保底进度（${save.pity ?? 0} / ${GACHA.pityMax}）</span>
            <div class="pity-track"><i style="width:${Math.min(100, ((save.pity ?? 0) / GACHA.pityMax) * 100).toFixed(1)}%"></i></div>
            <span style="color:var(--gold-hi)">还差 ${Math.max(1, GACHA.pityMax - (save.pity ?? 0))} 抽必出传说</span>
          </div>
        </div>

        <div style="display:flex;justify-content:center;gap:20px">
          <button class="octo-btn" style="min-width:210px;height:62px" data-action="pull:1" ${can1 ? '' : 'disabled'}>
            <span class="btn-title">单 抽</span>
            <span class="btn-sub">消耗 ${GACHA.singleCost} 星尘 · 快捷键 [1]</span>
          </button>
          <button class="octo-btn primary" style="min-width:230px;height:62px" data-action="pull:10" ${can10 ? '' : 'disabled'}>
            <span class="btn-title">十 连 祈 愿</span>
            <span class="btn-sub">消耗 ${GACHA.tenCost} 星尘（9 折）· 快捷键 [2]</span>
          </button>
        </div>

        <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:12px;margin-top:auto">
          ${rosterCards}
        </div>
      </div>
      <div class="shell-footer">Esc 返回大厅 · 1 单抽 · 2 十连</div>
      ${revealModal}
    </div>`;
}

// ============================================================================
// 7. 爬塔地图（左侧可滚动 20 层塔卷 + 塔罗风路径选择卡 + 像素头像队伍状态）
// ============================================================================
function nodeLines(run: RunState, kind: NodeKind): string[] {
  const def = TOWER[Math.min(run.floor, TOWER_TOTAL) - 1];
  const base = ENEMIES[def.enemyId];
  const fightName = floorEnemy(run.floor).name;
  switch (kind) {
    case 'fight': return [`遭遇 ${fightName}`, '标准战斗 · 胜后遗物三选一', '星尘 +2 · 金币 +10'];
    case 'elite': return [`精英·${base.name}`, '强敌硬仗 · 胜后遗物四选一', '星尘 +5 · 金币 +20'];
    case 'rest': return ['篝火营地', '全员回复 25% 最大生命', '无战斗 · 直接前进'];
    case 'treasure': return ['遗迹宝箱', '随机开启一件未拥有遗物', '无战斗 · 直接前进'];
    case 'shop': return ['圣殿行商', '购买道具 / 专属遗物 / 圣泉疗伤', `当前持有金币 ${run.gold}G`];
    case 'event': return ['未知奇遇', '祭坛、铁匠或古神雕像的命运抉择', '高风险高收益 · 无战斗'];
    case 'boss': return [fightName, '最终试炼 · 击破即登顶', '登顶额外 +20 星尘'];
  }
}

export function renderMapDom(
  run: RunState, save: MetaSave, portraits: PortraitCache, abandonConfirm = false, selectedMapHero: string | null = null,
): string {
  const rows: string[] = [];
  for (let f = TOWER_TOTAL; f >= 1; f--) {
    const isCur = f === run.floor;
    const done = f < run.floor;
    const isBoss = f === TOWER_TOTAL;
    const def = TOWER[f - 1];
    const base = ENEMIES[def.enemyId];
    const sub = done || isCur ? (def.elite ? `精英·${base.name}` : base.name) : '？？？';
    const gemCol = isBoss ? 'var(--red)' : done ? 'rgba(232,188,102,0.45)' : isCur ? 'var(--gold-hi)' : '#2d3342';
    rows.push(`
      <div class="tower-row${isCur ? ' current' : ''}${done ? ' done' : ''}${isBoss ? ' boss' : ''}" ${isCur ? 'data-current-floor="1"' : ''}>
        <i class="gem-dot${isCur ? ' glow' : ''}" style="width:8px;height:8px;background:${gemCol};color:${gemCol}"></i>
        <div>
          <div class="fl" style="color:${isCur ? 'var(--gold-hi)' : done ? 'var(--slate)' : 'var(--muted)'}">${isBoss ? '塔顶决战' : `第 ${f} 层`}</div>
          <div class="sub">${esc(sub)}</div>
        </div>
        <div class="st" style="color:${isCur ? 'var(--gold-hi)' : 'var(--green)'}">${done ? '✓' : isCur ? '◀ 当前' : ''}</div>
      </div>`);
  }

  const curFloorDef = TOWER[Math.min(run.floor, TOWER_TOTAL) - 1];
  const scoutEnemy = ENEMIES[curFloorDef.enemyId];
  const scoutArt = Boolean(portraits.hasEnemyArt[curFloorDef.enemyId]);
  const scoutAvatar = (scoutArt ? portraits.enemyBusts[curFloorDef.enemyId] : portraits.enemies[curFloorDef.enemyId]) ?? portraits.boss;

  const nodeCards = run.nodes.map((kind, i) => {
    const m = NODE_META[kind];
    const lines = nodeLines(run, kind);
    const isCombat = kind === 'fight' || kind === 'elite' || kind === 'boss';
    const scoutChips: string[] = [];
    if (isCombat && scoutEnemy) {
      if (scoutEnemy.profile && scoutEnemy.profile !== 'normal') {
        scoutChips.push(`<span class="chip" style="color:#d8ae6e">${PROFILE_NAMES[scoutEnemy.profile]}</span>`);
      }
      if (scoutEnemy.magicBreakOnly) {
        scoutChips.push(`<span class="chip" style="color:#8ad4ff">魔攻破防×2</span>`);
      }
      for (const imm of scoutEnemy.comboImmune ?? []) {
        scoutChips.push(`<span class="chip" style="color:${GEM[imm]}">${COMBO_NAMES[imm]}免疫</span>`);
      }
    }
    const emblemHtml = isCombat
      ? `<div class="node-emblem enemy-scout" style="border-color:${m.color}"><img class="${scoutArt ? 'art-img' : 'pixel-img'}" src="${scoutAvatar}" alt=""></div>`
      : `<div class="node-emblem" style="color:${m.color}">${nodeIcon(kind)}</div>`;
    return `
      <div class="octo-panel ornate node-card" style="border-color:${m.color};--accent-glow:${m.glow}" data-action="node:${kind}">
        ${emblemHtml}
        <h3>${m.title}</h3>
        <div class="node-lines">
          <div class="l0" style="color:${m.color}">${esc(lines[0])}</div>
          <div class="l1">${esc(lines[1])}</div>
          <div class="l2">${esc(lines[2])}</div>
        </div>
        ${scoutChips.length > 0 ? `<div class="map-scout-row">${scoutChips.join('')}</div>` : ''}
        <div class="node-card-foot">
          <span class="hotkey">${i + 1}</span>
          <span>点击或按数字键前进</span>
        </div>
      </div>`;
  }).join('');

  // 按当前 run.party 的「前卫 0..2 → 后备 0..2」顺序排列，支持战前临阵点击互换！
  const orderedParty = Object.values(run.party).sort((a, b) =>
    (a.front === b.front ? a.slot - b.slot : a.front ? -1 : 1),
  );
  const partyCells = orderedParty.map(cfg => {
    const id = cfg.id;
    const max = run.maxHp[id] ?? cfg.hp;
    const hp = run.hp[id] ?? max;
    const pct = Math.max(0, Math.min(100, (hp / max) * 100));
    const col = pct > 50 ? 'var(--green)' : pct > 25 ? 'var(--gold)' : 'var(--red)';
    const isSel = selectedMapHero === id;
    const roleBadge = cfg.front ? `前${cfg.slot + 1}` : `备${cfg.slot + 1}`;
    return `
      <button class="map-hero-cell selectable${isSel ? ' selected' : ''}" data-action="maphero:${esc(id)}" title="点击两名英雄可临阵互换前卫/后备位置">
        <div class="map-hero-head">
          <img class="${portraits.hasArt[id] ? 'art-img' : 'pixel-img'}" src="${portraits.chars[id] ?? ''}" alt="">
          <span>${esc(cfg.name.split('·')[1] ?? cfg.name)}</span>
          <small class="slot-badge${cfg.front ? ' front' : ''}">${roleBadge}</small>
        </div>
        <div class="mini-bar"><i style="width:${pct.toFixed(1)}%;background:${col}"></i></div>
        <div style="font-family:var(--mono);font-size:10px;color:var(--slate)">${hp}/${max}</div>
      </button>`;
  }).join('');

  const relicNames = run.relics.length === 0
    ? '<span style="color:var(--muted)">暂无遗物</span>'
    : esc(run.relics.map(id => RELICS.find(r => r.id === id)?.name ?? id).slice(0, 5).join('、') + (run.relics.length > 5 ? '…' : ''));

  return `
    <div class="screen-layer">
      ${shellHeader(`星穹圣殿 · 第 ${run.floor} / ${TOWER_TOTAL} 层`, save.dust)}
      <div class="map-layout">
        <div class="octo-panel ornate tower-scroll-panel">
          <div class="tower-scroll-head">高塔阶梯</div>
          <div class="tower-list">${rows.join('')}</div>
        </div>

        <div class="map-stage">
          <div class="map-stage-title">
            <h2>选择前路</h2>
            <p>规划路线与补给 · 第 ${TOWER_TOTAL} 层迎接塔顶决战</p>
          </div>
          <div class="node-row">${nodeCards}</div>
          <div style="display:flex;gap:12px">
            <button class="octo-btn" style="padding:6px 18px" data-action="map:saveHub">
              <span class="btn-title" style="font-size:12px;letter-spacing:2px">暂存返回大厅</span>
            </button>
            <button class="octo-btn danger" style="padding:6px 18px" data-action="abandon:ask">
              <span class="btn-title" style="font-size:12px;letter-spacing:2px">放弃本轮挑战</span>
            </button>
          </div>
        </div>

        <div class="octo-panel map-bottom">
          <div class="map-party-grid">${partyCells}</div>
          <div class="map-bag">
            <div style="display:flex;align-items:center;justify-content:space-between">
              <span style="font-size:12px;color:var(--slate)">持有金币</span>
              <span style="font-family:var(--mono);font-size:16px;font-weight:700;color:var(--gold-hi)">${run.gold} G</span>
            </div>
            <div style="font-size:11px;color:var(--gold);line-height:1.4">遗物 ×${run.relics.length}：${relicNames}</div>
          </div>
        </div>
      </div>
      ${abandonConfirm ? `
        <div class="modal-backdrop">
          <div class="octo-panel ornate b-submodal" style="width:420px;text-align:center">
            <h3>返回或放弃本轮？</h3>
            <p style="font-size:12px;color:var(--slate);margin:0 0 16px;line-height:1.6">
              当前位于第 <b>${run.floor}</b> 层（遗物 ×${run.relics.length} · 金币 ${run.gold}G）。<br>
              您可以「暂存进度」稍后继续，或直接放弃本轮。
            </p>
            <div style="display:flex;flex-direction:column;gap:10px">
              <button class="octo-btn primary" data-action="abandon:cancel"><span class="btn-title" style="font-size:14px">继续探索高塔</span></button>
              <button class="octo-btn" data-action="map:saveHub"><span class="btn-title" style="font-size:14px">暂存进度返回大厅</span><span class="btn-sub">下次可从第 ${run.floor} 层断点续玩</span></button>
              <button class="octo-btn danger" data-action="abandon:confirm"><span class="btn-title" style="font-size:14px">确认放弃本轮挑战</span></button>
            </div>
          </div>
        </div>` : ''}
      <div class="shell-footer">1 / 2 选择路径 · 点击底部任意两名英雄可临阵互换前卫/后备 · Esc 暂存或放弃</div>
    </div>`;
}

// ============================================================================
// 8. 遗迹商店（补给道具 + 专属遗物直购/刷新 + 圣泉休整）
// ============================================================================
export function renderShopDom(run: RunState, save: MetaSave): string {
  const rows = ITEMS.map(it => {
    const bought = run.shopBought.includes(it.id);
    const afford = run.gold >= it.cost;
    const own = run.items[it.id] ?? 0;
    const actionBtn = bought
      ? `<span class="chip" style="color:var(--muted);padding:6px 14px;font-size:12px">已售罄</span>`
      : `<button class="octo-btn${afford ? ' primary' : ''}" style="min-width:118px;padding:8px 14px" data-action="buy:${esc(it.id)}" ${afford ? '' : 'disabled'}>
           <span class="btn-title" style="font-size:14px">${afford ? '购 买' : '金币不足'}</span>
         </button>`;
    return `
      <div class="octo-panel ornate shop-item-card">
        <div class="shop-item-icon">${itemIcon(it.id)}</div>
        <div style="flex:1">
          <div style="display:flex;align-items:baseline;gap:10px">
            <span style="font-size:17px;font-weight:700">${esc(it.name)}</span>
            ${own > 0 ? `<span class="chip" style="color:var(--cyan)">已持有 ×${own}</span>` : ''}
          </div>
          <div style="font-size:12px;color:var(--slate);margin-top:3px">${esc(it.desc)}</div>
        </div>
        <div style="font-family:var(--mono);font-size:16px;font-weight:700;color:${afford ? 'var(--gold-hi)' : 'var(--red)'};min-width:64px;text-align:right">
          ${it.cost} G
        </div>
        ${actionBtn}
      </div>`;
  }).join('');

  const featuredRelic = run.shopRelicId ? RELICS.find(r => r.id === run.shopRelicId) : null;
  const canBuyRelic = Boolean(featuredRelic && run.gold >= SHOP_RELIC_COST);
  const canReroll = run.gold >= SHOP_REROLL_COST && RELICS.some(r => !run.relics.includes(r.id) && r.id !== run.shopRelicId);
  const canHeal = !run.shopHealed && run.gold >= SHOP_HEAL_COST;
  const relicTierCol = featuredRelic?.tier === 'legend' ? '#f5c767' : featuredRelic?.tier === 'rare' ? '#bf8cff' : 'var(--gold)';

  const relicCardHtml = featuredRelic
    ? `<div class="octo-panel ornate shop-item-card" style="border-color:${relicTierCol}">
         <div class="shop-item-icon" style="color:${relicTierCol};border-color:${relicTierCol}">${ICONS.relic}</div>
         <div style="flex:1">
           <div style="display:flex;align-items:center;gap:8px">
             <span style="font-size:17px;font-weight:700;color:${relicTierCol}">${esc(featuredRelic.name)}</span>
             ${featuredRelic.archetype ? `<span class="chip" style="color:${relicTierCol}">${esc(featuredRelic.archetype)}</span>` : ''}
             <span class="chip" style="color:var(--gold-hi)">镇店圣遗物</span>
           </div>
           <div style="font-size:12px;color:var(--slate);margin-top:3px">${esc(featuredRelic.desc)}</div>
         </div>
         <div style="font-family:var(--mono);font-size:16px;font-weight:700;color:${canBuyRelic ? 'var(--gold-hi)' : 'var(--red)'};min-width:64px;text-align:right">
           ${SHOP_RELIC_COST} G
         </div>
         <div style="display:flex;gap:8px">
           <button class="octo-btn${canBuyRelic ? ' primary' : ''}" style="min-width:104px;padding:8px 12px" data-action="shop:relic" ${canBuyRelic ? '' : 'disabled'}>
             <span class="btn-title" style="font-size:13.5px">${canBuyRelic ? '直 购' : '金币不足'}</span>
           </button>
           <button class="octo-btn" style="padding:8px 12px" data-action="shop:reroll" ${canReroll ? '' : 'disabled'} title="花费 ${SHOP_REROLL_COST}G 刷新一件新遗物">
             <span class="btn-title" style="font-size:12.5px">刷新 ${SHOP_REROLL_COST}G</span>
           </button>
         </div>
       </div>`
    : `<div class="octo-panel shop-item-card" style="opacity:0.65">
         <div class="shop-item-icon">${ICONS.relic}</div>
         <div style="flex:1;font-size:13px;color:var(--muted)">镇店圣遗物已售罄或已全部集齐</div>
       </div>`;

  const healCardHtml = `
    <div class="octo-panel ornate shop-item-card" style="border-color:rgba(110,224,138,0.45)">
      <div class="shop-item-icon" style="color:var(--green);border-color:rgba(110,224,138,0.5)">${ICONS.heal}</div>
      <div style="flex:1">
        <div style="font-size:17px;font-weight:700;color:var(--green)">圣泉休整</div>
        <div style="font-size:12px;color:var(--slate);margin-top:3px">饮用圣殿甘泉，立即为全队回复 35% 最大生命（每次进店限 1 次）</div>
      </div>
      <div style="font-family:var(--mono);font-size:16px;font-weight:700;color:${canHeal ? 'var(--gold-hi)' : 'var(--muted)'};min-width:64px;text-align:right">
        ${SHOP_HEAL_COST} G
      </div>
      ${run.shopHealed
        ? `<span class="chip" style="color:var(--muted);padding:6px 14px;font-size:12px">已休整</span>`
        : `<button class="octo-btn${canHeal ? ' primary' : ''}" style="min-width:118px;padding:8px 14px" data-action="shop:heal" ${canHeal ? '' : 'disabled'}>
             <span class="btn-title" style="font-size:14px">${canHeal ? '疗 伤' : '金币不足'}</span>
           </button>`}
    </div>`;

  return `
    <div class="screen-layer">
      ${shellHeader('圣殿行商', save.dust, '离开')}
      <div class="shop-wrap" style="gap:10px">
        <div class="octo-panel" style="padding:9px 24px;display:flex;align-items:center;gap:14px">
          <span style="width:20px;height:20px;color:var(--gold-hi)">${ICONS.coin}</span>
          <span style="font-size:13px;color:var(--slate)">持有金币</span>
          <span style="font-family:var(--mono);font-size:20px;font-weight:700;color:var(--gold-hi)">${run.gold} G</span>
          <span style="font-size:11.5px;color:var(--muted);padding-left:12px;border-left:1px solid var(--gold-line)">道具战中按 [4/5/6] 使用 · 镇店遗物支持刷新构筑</span>
        </div>
        ${relicCardHtml}
        ${healCardHtml}
        ${rows}
        <button class="octo-btn primary" style="min-width:220px;margin-top:auto" data-action="leave">
          <span class="btn-title" style="font-size:15px">离开商店继续前行</span>
        </button>
      </div>
      <div class="shell-footer">Esc 离开商店 · 金币与道具仅本轮爬塔有效</div>
    </div>`;
}

// ============================================================================
// 8.5 圣殿奇遇事件界面（风险收益抉择）
// ============================================================================
export function renderEventDom(run: RunState, save: MetaSave): string {
  const ev = run.activeEventId ? eventById(run.activeEventId) : null;
  if (!ev) return '';
  const optsHtml = ev.options.map((opt, idx) => {
    const canAfford = !opt.costGold || run.gold >= opt.costGold;
    const isRisk = Boolean(opt.hpDeltaPct && opt.hpDeltaPct < 0);
    return `
      <button class="octo-btn event-opt-btn${isRisk ? ' danger' : idx === 0 ? ' primary' : ''}" data-action="event:${idx}" ${canAfford ? '' : 'disabled'}>
        <div style="display:flex;align-items:center;justify-content:space-between;width:100%;gap:12px">
          <span class="btn-title" style="font-size:16px">${esc(opt.label)}</span>
          <span class="hotkey">${idx + 1}</span>
        </div>
        <span class="btn-sub" style="font-size:12px;color:${canAfford ? 'var(--slate)' : 'var(--red)'}">
          ${canAfford ? esc(opt.hint) : `金币不足（需要 ${opt.costGold}G，当前 ${run.gold}G）`}
        </span>
      </button>`;
  }).join('');

  return `
    <div class="screen-layer">
      ${shellHeader(`圣殿奇遇 · 第 ${run.floor} 层`, save.dust)}
      <div class="event-wrap">
        <div class="octo-panel ornate event-card">
          <div class="event-emblem">${ICONS.magic}</div>
          <div class="event-sub">${esc(ev.subtitle)}</div>
          <h2 class="event-title">${esc(ev.title)}</h2>
          <div class="event-divider"></div>
          <p class="event-desc">${esc(ev.desc)}</p>
          <div class="event-meta-bar">
            <span>持有金币 <b style="color:var(--gold-hi)">${run.gold}G</b></span>
            <span>已收集遗物 <b style="color:var(--purple)">${run.relics.length} 件</b></span>
          </div>
          <div class="event-opts">${optsHtml}</div>
        </div>
      </div>
      <div class="shell-footer">点击选项或按数字键 1 / 2 / 3 做出命运抉择</div>
    </div>`;
}

// ============================================================================
// 9. 层间遗物奖励浮层 & 10. 爬塔结局结算浮层
// ============================================================================
export function renderRewardModalDom(run: RunState, rewards: RelicDef[]): string {
  const cards = rewards.map((r, i) => {
    const tierCol = r.tier === 'legend' ? '#f5c767' : r.tier === 'rare' ? '#c290ff' : 'var(--gold)';
    const tierLbl = r.tier === 'legend' ? '传说构筑' : r.tier === 'rare' ? '稀有遗物' : '圣殿遗物';
    return `
    <div class="octo-panel ornate reward-card" style="border-color:${tierCol}" data-action="reward:${i}">
      <div style="width:100%;display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <span class="chip" style="color:${tierCol}">${r.archetype ? `${esc(r.archetype)} · ` : ''}${tierLbl}</span>
        <span class="hotkey">${i + 1}</span>
      </div>
      <div style="width:52px;height:52px;padding:10px;border:1px solid ${tierCol};color:${tierCol};background:radial-gradient(circle, rgba(232,188,102,0.22), rgba(8,10,16,0.9));margin-bottom:14px">${ICONS.relic}</div>
      <div style="font-size:20px;font-weight:700;color:${r.tier === 'legend' ? 'var(--gold-hi)' : 'var(--ivory)'}">${esc(r.name)}</div>
      <div style="width:64px;height:1px;background:${tierCol};margin:11px 0;opacity:0.65"></div>
      <div style="font-size:12.5px;color:var(--slate);line-height:1.5">${esc(r.desc)}</div>
      <div style="margin-top:auto;padding-top:14px;font-size:11px;color:${tierCol};letter-spacing:2px">▶ 点击收入战利品</div>
    </div>`;
  }).join('');

  const owned = run.relics.length > 0
    ? `<div style="font-size:12px;color:var(--slate)">已拥有遗物：${esc(run.relics.map(id => RELICS.find(r => r.id === id)?.name ?? id).join('、'))}</div>`
    : '';

  return `
    <div class="modal-backdrop">
      <div class="modal-title">
        <h2>第 ${run.floor} / ${TOWER_TOTAL} 层突破</h2>
        <p>从战利品中挑选一件圣遗物（点击卡片或按数字键 1-${rewards.length}）</p>
      </div>
      <div class="reward-grid">${cards}</div>
      ${owned}
    </div>`;
}

export function renderEndModalDom(run: RunState, summary: RunSummary, save: MetaSave, portraits: PortraitCache): string {
  const won = run.phase === 'won';
  const relics = run.relics.length > 0
    ? `<div style="font-size:12px;color:var(--slate);max-width:580px;line-height:1.5">收集遗物：${esc(run.relics.map(id => RELICS.find(r => r.id === id)?.name ?? id).join('、'))}</div>`
    : '';
  // 本轮战绩复盘（最高单发伤害 / 素质四连次数 / 输出 MVP）
  const dmgEntries = Object.entries(run.stats.damageByHero ?? {}).sort((a, b) => b[1] - a[1]);
  const mvpEntry = dmgEntries[0];
  const mvpName = mvpEntry ? (PARTY[mvpEntry[0]]?.name ?? mvpEntry[0]) : '—';
  const mvpDmg = mvpEntry ? mvpEntry[1] : 0;
  const maxHit = run.stats.maxHit ?? 0;
  const smashes = run.stats.smashes ?? 0;
  const mvpBarHtml = `
    <div class="end-mvp-bar">
      <div class="end-mvp-item"><span>最高单发</span><b>${maxHit > 0 ? maxHit : '—'}</b></div>
      <div class="end-mvp-item"><span>四重连携</span><b style="color:var(--purple)">${smashes} 次</b></div>
      <div class="end-mvp-item"><span>输出 MVP</span><b style="color:var(--gold-hi)">${esc(mvpName.split('·')[1] ?? mvpName)}${mvpDmg > 0 ? ` (${mvpDmg})` : ''}</b></div>
    </div>`;
  const heroGrowthHtml = save.partyOrder.slice(0, 6).map(id => {
    const cfg = PARTY[id];
    const prog = heroProgress(save, id);
    const pct = prog.need > 0 ? Math.min(100, (prog.xp / prog.need) * 100) : 100;
    const readyTransfer = availableTransfers(save.levels, save.classes, id).length > 0;
    const tip = readyTransfer
      ? '<span style="color:var(--gold-hi)">★ 可转职</span>'
      : prog.lv < 20
        ? `距转职 ${20 - prog.lv}级`
        : (save.classes[id] ? '已转职' : '满级');
    return `
      <div class="end-hero-cell">
        <div class="end-hero-top">
          <img class="${portraits.hasArt[id] ? 'art-img' : 'pixel-img'}" src="${portraits.chars[id] ?? ''}" alt="">
          <div style="min-width:0;flex:1">
            <div class="en">${esc(cfg.name.split('·')[1] ?? cfg.name)} <span style="color:var(--gold-hi)">Lv.${prog.lv}</span></div>
            <div class="et">${tip}</div>
          </div>
        </div>
        <div class="mini-bar"><i style="width:${pct.toFixed(1)}%;background:var(--green)"></i></div>
      </div>`;
  }).join('');

  return `
    <div class="modal-backdrop">
      <div class="octo-panel ornate" style="width:650px;padding:28px 32px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:12px">
        <div style="width:52px;height:52px;padding:10px;border:1px solid ${won ? 'var(--gold-hi)' : 'var(--red)'};color:${won ? 'var(--gold-hi)' : 'var(--red)'}">
          ${won ? ICONS.crown : ICONS.skull}
        </div>
        <h2 style="margin:0;font-size:36px;letter-spacing:8px;color:${won ? 'var(--gold-hi)' : 'var(--red)'}">
          ${won ? '塔顶登顶！' : '挑战失败'}
        </h2>
        <div style="font-size:14px;color:var(--ivory)">到达第 <b>${run.floor} / ${TOWER_TOTAL}</b> 层 · 遗物 <b>${run.relics.length}</b> 件</div>
        ${relics}
        <div style="display:flex;gap:14px;margin:4px 0">
          <div class="octo-panel" style="padding:8px 20px">
            <div style="font-size:11px;color:var(--muted)">星尘收益</div>
            <div style="font-family:var(--mono);font-size:21px;font-weight:700;color:var(--gold-hi)">+${summary.dustGained}</div>
          </div>
          ${summary.xpGained > 0 ? `
          <div class="octo-panel" style="padding:8px 20px">
            <div style="font-size:11px;color:var(--muted)">全队经验</div>
            <div style="font-family:var(--mono);font-size:21px;font-weight:700;color:var(--green)">+${summary.xpGained}${summary.levelsGained > 0 ? ` <small>↑${summary.levelsGained}级</small>` : ''}</div>
          </div>` : ''}
        </div>
        ${mvpBarHtml}
        <div class="end-growth-grid">${heroGrowthHtml}</div>
        ${summary.newBest ? `<div class="chip" style="color:var(--gold-hi);font-size:12px;padding:4px 14px">◆ 突破个人最佳纪录 ◆</div>` : ''}
        <button class="octo-btn primary" style="min-width:220px;margin-top:4px" data-action="end:hub">
          <span class="btn-title" style="font-size:16px">返回冒险者协会</span>
          <span class="btn-sub">按 Enter 或点击继续</span>
        </button>
      </div>
    </div>`;
}
