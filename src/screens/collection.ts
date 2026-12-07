/**
 * 收集图鉴：英雄（星级）/ 遗物 / 敌种 三个页签。
 * 未解锁条目显示为轮廓，遭遇过的敌种与获得过的遗物自动点亮。
 */
import { VIEW_W } from '../ui/stage';
import { SERIF, MONO, GOLD, TEXT, DIM, FAINT, CYAN, RED, PURPLE, panel, header, backButton, footer, stars, diamond, chip, type Hit } from '../ui/widgets';
import { PARTY, SKILLS } from '../../config/battle';
import { COMBO_NAMES, PROFILE_NAMES, RARITY_NAMES, RARITY_COLORS, type ComboTag } from '../battle/types';
import { RELICS } from '../../config/relics';
import { ENEMIES } from '../../config/enemies';
import { CLASSES, GROWTH_LABELS } from '../../config/classes';
import { heroLevel, leveledHero } from '../meta/level';
import { STAR_MAX, type MetaSave } from '../meta/save';
import { CHAR_ANIMS, CHAR_FRAME, frameAt, type Assets } from '../ui/sprites';

export type CollectionTab = 'heroes' | 'classes' | 'relics' | 'enemies';

const GEM: Record<ComboTag, string> = {
  none: '#3a4050', break: '#ff6b5e', topple: '#e8b34b', launch: '#3fd8c2', smash: '#b48aff',
};

const TABS: [CollectionTab, string][] = [
  ['heroes', '英 雄'], ['classes', '职 业'], ['relics', '遗 物'], ['enemies', '敌 种'],
];

export function drawCollection(ctx: CanvasRenderingContext2D, save: MetaSave, tab: CollectionTab, now: number, assets: Assets): Hit[] {
  header(ctx, '收 集 图 鉴', save.dust);
  const hits: Hit[] = [backButton(ctx, '大厅')];

  // 页签
  const tw = 150, th = 36, tgap = 14;
  const tx0 = (VIEW_W - (TABS.length * tw + (TABS.length - 1) * tgap)) / 2;
  TABS.forEach(([id, label], i) => {
    const x = tx0 + i * (tw + tgap), y = 80;
    const active = id === tab;
    ctx.fillStyle = active ? 'rgba(46,38,20,0.95)' : 'rgba(20,23,32,0.92)';
    ctx.fillRect(x, y, tw, th);
    ctx.strokeStyle = active ? GOLD : 'rgba(232,179,75,0.22)';
    ctx.lineWidth = active ? 1.5 : 1;
    ctx.strokeRect(x + 0.5, y + 0.5, tw - 1, th - 1);
    ctx.font = `bold 15px ${SERIF}`;
    ctx.fillStyle = active ? GOLD : DIM;
    ctx.textAlign = 'center';
    ctx.fillText(label, x + tw / 2, y + 24);
    ctx.textAlign = 'left';
    hits.push({ x, y, w: tw, h: th, id: `tab:${id}` });
  });

  const frame = frameAt(CHAR_ANIMS.idle, now);
  if (tab === 'heroes') drawHeroes(ctx, save, assets, frame, now, hits);
  else if (tab === 'classes') drawClasses(ctx, save, assets, frame, now, hits);
  else if (tab === 'relics') drawRelics(ctx, save, now);
  else drawEnemies(ctx, save, now);

  footer(ctx, 'Esc 返回大厅 · 点击页签切换 · 英雄/职业卡可看详情');
  return hits;
}

function drawHeroes(ctx: CanvasRenderingContext2D, save: MetaSave, assets: Assets, frame: number, now: number, hits: Hit[]): void {
  const ids = Object.keys(PARTY);
  const CW = 196, CH = 320, GAP = 14;
  const x0 = (VIEW_W - (ids.length * CW + (ids.length - 1) * GAP)) / 2;
  ids.forEach((id, i) => {
    const cfg = leveledHero(id, save.levels, save.classes[id]);
    const lv = heroLevel(save.levels, id).lv;
    const x = x0 + i * (CW + GAP), y = 150;
    panel(ctx, x, y, CW, CH, 0.9);
    // 立绘
    const size = 120;
    ctx.drawImage(
      assets.chars[id],
      frame * CHAR_FRAME, CHAR_ANIMS.idle.row * CHAR_FRAME, CHAR_FRAME, CHAR_FRAME,
      x + (CW - size) / 2, y + 22, size, size,
    );
    ctx.strokeStyle = 'rgba(232,179,75,0.18)';
    ctx.strokeRect(x + (CW - size) / 2 + 0.5, y + 22.5, size - 1, size - 1);
    ctx.textAlign = 'center';
    ctx.font = `bold 16px ${SERIF}`;
    ctx.fillStyle = TEXT;
    ctx.fillText(cfg.name, x + CW / 2, y + 176);
    const clsStr = cfg.cls;
    const rarStr = ` · ${RARITY_NAMES[cfg.rarity]}`;
    ctx.font = `12px ${SERIF}`;
    const cw2 = ctx.measureText(clsStr).width;
    const rw2 = ctx.measureText(rarStr).width;
    ctx.textAlign = 'left';
    ctx.fillStyle = cfg.color;
    ctx.fillText(clsStr, x + CW / 2 - (cw2 + rw2) / 2, y + 198);
    ctx.fillStyle = RARITY_COLORS[cfg.rarity];
    ctx.fillText(rarStr, x + CW / 2 - (cw2 + rw2) / 2 + cw2, y + 198);
    ctx.textAlign = 'center';
    stars(ctx, x + CW / 2, y + 226, save.stars[id] ?? 1, STAR_MAX, 'center', 16);
    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = DIM;
    ctx.fillText(`Lv ${lv} · HP ${cfg.hp} · 速 ${cfg.spd}`, x + CW / 2, y + 254);
    // 技能列表
    const sk = SKILLS[cfg.skills[0]];
    const sk2 = SKILLS[cfg.skills[1]];
    ctx.font = `11px ${SERIF}`;
    ctx.fillStyle = FAINT;
    ctx.fillText(`${sk.name} · ${sk2.name}`, x + CW / 2, y + 278);
    ctx.fillText('点击查看英雄档案', x + CW / 2, y + 300);
    ctx.textAlign = 'left';
    hits.push({ x, y, w: CW, h: CH, id: `heroinfo:${id}` });
    // 呼吸微光
    const glow = 0.12 + 0.08 * Math.sin(now * 2 + i);
    ctx.strokeStyle = `rgba(232,179,75,${glow})`;
    ctx.strokeRect(x - 2.5, y - 2.5, CW + 5, CH + 5);
  });
}

function drawClasses(ctx: CanvasRenderingContext2D, save: MetaSave, assets: Assets, frame: number, now: number, hits: Hit[]): void {
  const CW = 372, CH = 214, GAPX = 18, GAPY = 20;
  const x0 = (VIEW_W - (3 * CW + 2 * GAPX)) / 2;
  CLASSES.forEach((c, i) => {
    const hero = Object.values(PARTY).find(h => h.cls === c.id);
    const color = hero?.color ?? GOLD;
    const x = x0 + (i % 3) * (CW + GAPX);
    const y = 130 + Math.floor(i / 3) * (CH + GAPY);
    panel(ctx, x, y, CW, CH, 0.92);

    // 标题行：宝石 + 职业名 + 路线签
    diamond(ctx, x + 36, y + 30, 10, color, Math.sin(now * 2.2 + i) > 0.2);
    ctx.font = `bold 18px ${SERIF}`;
    ctx.fillStyle = TEXT;
    ctx.fillText(c.name, x + 56, y + 36);
    const nw = ctx.measureText(c.name).width;
    chip(ctx, x + 56 + nw + 10, y + 20, c.line, '#c9a06a');

    // 定位/武器签
    let cx = x + 18;
    cx += chip(ctx, cx, y + 50, c.role, GOLD) + 6;
    cx += chip(ctx, cx, y + 50, c.combat, '#8a8f9c') + 6;
    chip(ctx, cx, y + 50, `武器 ${c.weapon}`, '#5a6070');

    // 成长六维（星点）
    const cellW = (CW - 36) / 6;
    c.growth.forEach((g, gi) => {
      const gx = x + 18 + gi * cellW;
      ctx.textAlign = 'center';
      ctx.font = `10px ${SERIF}`;
      ctx.fillStyle = FAINT;
      ctx.fillText(GROWTH_LABELS[gi], gx + cellW / 2, y + 88);
      const dotW = 6, gap = 2, total = 5 * dotW + 4 * gap;
      for (let d = 0; d < 5; d++) {
        ctx.fillStyle = d < g ? color : '#242833';
        ctx.fillRect(gx + (cellW - total) / 2 + d * (dotW + gap), y + 96, dotW, 6);
      }
      ctx.textAlign = 'left';
    });

    // 特色
    ctx.font = `12px ${SERIF}`;
    ctx.fillStyle = DIM;
    wrapText(ctx, c.desc, x + 18, y + 126, CW - 36, 18);

    // 持有英雄（点击跳转档案）
    ctx.strokeStyle = 'rgba(232,179,75,0.14)';
    ctx.beginPath();
    ctx.moveTo(x + 18, y + 150); ctx.lineTo(x + CW - 18, y + 150);
    ctx.stroke();
    if (hero) {
      ctx.drawImage(
        assets.chars[hero.id],
        frame * CHAR_FRAME, CHAR_ANIMS.idle.row * CHAR_FRAME, CHAR_FRAME, CHAR_FRAME,
        x + 18, y + 156, 48, 48,
      );
      ctx.font = `bold 14px ${SERIF}`;
      ctx.fillStyle = TEXT;
      ctx.fillText(hero.name, x + 78, y + 176);
      ctx.font = `11px ${SERIF}`;
      ctx.fillStyle = save.classes[hero.id] ? GOLD : FAINT;
      ctx.fillText(
        save.classes[hero.id] ? `已转职 · ${save.classes[hero.id]} · 点击查看档案` : '当前持有 · 点击查看英雄档案',
        x + 78, y + 194,
      );
      hits.push({ x, y, w: CW, h: CH, id: `heroinfo:${hero.id}` });
    } else {
      ctx.font = `12px ${SERIF}`;
      ctx.fillStyle = FAINT;
      ctx.fillText('当前无人持有此职业', x + 18, y + 182);
    }
  });
}

function drawRelics(ctx: CanvasRenderingContext2D, save: MetaSave, now: number): void {
  const cols = RELICS.length > 10 ? 7 : 5;
  const CW = cols === 7 ? 152 : 224, CH = cols === 7 ? 190 : 196, GAPX = cols === 7 ? 10 : 12, GAPY = 22;
  const x0 = (VIEW_W - (cols * CW + (cols - 1) * GAPX)) / 2;
  const fs = cols === 7 ? 10 : 12;
  RELICS.forEach((r, i) => {
    const x = x0 + (i % cols) * (CW + GAPX);
    const y = 152 + Math.floor(i / cols) * (CH + GAPY);
    const seen = save.relicsSeen.includes(r.id);
    panel(ctx, x, y, CW, CH, seen ? 0.94 : 0.6);
    const cx = x + CW / 2;
    if (seen) {
      const pulse = Math.sin(now * 2.4 + i) > 0;
      diamond(ctx, cx, y + 52, cols === 7 ? 14 : 17, GOLD, pulse);
      ctx.textAlign = 'center';
      ctx.font = `bold ${cols === 7 ? 15 : 17}px ${SERIF}`;
      ctx.fillStyle = TEXT;
      ctx.fillText(r.name, cx, y + (cols === 7 ? 90 : 96));
      ctx.strokeStyle = 'rgba(232,179,75,0.22)';
      ctx.beginPath();
      ctx.moveTo(x + 24, y + (cols === 7 ? 104 : 112)); ctx.lineTo(x + CW - 24, y + (cols === 7 ? 104 : 112));
      ctx.stroke();
      ctx.font = `${fs}px ${SERIF}`;
      ctx.fillStyle = DIM;
      ctx.fillText(r.desc, cx, y + (cols === 7 ? 128 : 140));
      ctx.font = `10px ${MONO}`;
      ctx.fillStyle = FAINT;
      ctx.fillText('已 收 录', cx, y + (cols === 7 ? 166 : 174));
    } else {
      diamond(ctx, cx, y + 52, cols === 7 ? 14 : 17, '#242833', false);
      ctx.textAlign = 'center';
      ctx.font = `bold ${cols === 7 ? 15 : 17}px ${SERIF}`;
      ctx.fillStyle = FAINT;
      ctx.fillText('？ ？ ？', cx, y + (cols === 7 ? 90 : 96));
      ctx.font = `${fs}px ${SERIF}`;
      ctx.fillStyle = '#3a4050';
      ctx.fillText('在爬塔中拾取以解锁', cx, y + (cols === 7 ? 128 : 140));
    }
    ctx.textAlign = 'left';
  });
}

function drawEnemies(ctx: CanvasRenderingContext2D, save: MetaSave, now: number): void {
  const ids = Object.keys(ENEMIES);
  const cols = ids.length > 6 ? 4 : 3;
  const compact = cols === 4;
  const CW = compact ? 268 : 372, CH = compact ? 162 : 212, GAPX = 18, GAPY = compact ? 14 : 22;
  const x0 = (VIEW_W - (cols * CW + (cols - 1) * GAPX)) / 2;
  const fs = compact ? 11 : 12;
  // 内容行基线（紧凑模式压缩）
  const ry = compact ? { name: 36, chip: 46, hp: 88, skill: 108, tough: 128, smash: 146 } : { name: 42, chip: 54, hp: 106, skill: 130, tough: 152, smash: 174 };
  ids.forEach((id, i) => {
    const cfg = ENEMIES[id];
    const x = x0 + (i % cols) * (CW + GAPX);
    const y = 130 + Math.floor(i / cols) * (CH + GAPY);
    const seen = save.enemiesSeen.includes(id);
    panel(ctx, x, y, CW, CH, seen ? 0.94 : 0.6);
    if (!seen) {
      ctx.font = `bold 18px ${SERIF}`;
      ctx.fillStyle = FAINT;
      ctx.textAlign = 'center';
      ctx.fillText('？ ？ ？', x + CW / 2, y + 92);
      ctx.font = `11px ${SERIF}`;
      ctx.fillStyle = '#3a4050';
      ctx.fillText('尚未遭遇 · 抵达对应楼层以解锁', x + CW / 2, y + 120);
      ctx.textAlign = 'left';
      return;
    }
    // 头像色块
    const avatar = compact ? 52 : 64;
    ctx.fillStyle = cfg.color;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(x + 18, y + 20, avatar, avatar);
    ctx.globalAlpha = 1;
    if (cfg.hue) {
      ctx.fillStyle = 'rgba(11,14,20,0.25)';
      ctx.fillRect(x + 18, y + 20, avatar, avatar);
    }
    ctx.font = `bold ${compact ? 16 : 18}px ${SERIF}`;
    ctx.fillStyle = TEXT;
    ctx.fillText(cfg.name, x + (compact ? 90 : 96), y + ry.name);
    if (cfg.title && !compact) {
      ctx.font = `11px ${SERIF}`;
      ctx.fillStyle = 'rgba(232,179,75,0.55)';
      ctx.fillText(`· ${cfg.title}`, x + 96 + ctx.measureText(cfg.name).width + 34, y + ry.name);
    }
    let cx = x + (compact ? 90 : 96);
    if (cfg.profile) cx += chip(ctx, cx, y + ry.chip, PROFILE_NAMES[cfg.profile], '#c9a06a') + 6;
    for (const t of cfg.comboImmune ?? []) cx += chip(ctx, cx, y + 54, `${COMBO_NAMES[t]}免疫`, GEM[t]) + 6;

    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = DIM;
    ctx.fillText(`HP ${cfg.hp}  攻 ${cfg.atk}  防 ${cfg.def}  速 ${cfg.spd}`, x + 18, y + ry.hp);
    ctx.font = `${fs}px ${SERIF}`;
    ctx.fillStyle = FAINT;
    const skills = cfg.skills.map(s => s.name).join(' / ');
    ctx.fillText(`技能：${skills}`, x + 18, y + ry.skill);
    // 韧性剖面
    const tough = cfg.toughness;
    const toughStr = ['break', 'topple', 'launch', 'smash']
      .map(t => `${COMBO_NAMES[t as ComboTag]} ${tough[t as Exclude<ComboTag, 'none'>]}`)
      .join(' · ');
    ctx.fillStyle = '#4a5060';
    ctx.fillText(`韧性：${toughStr}`, x + 18, y + ry.tough);
    if ((cfg.smashMul ?? 0) > 0) {
      ctx.fillStyle = PURPLE;
      ctx.fillText(`落地追击 ×${cfg.smashMul}`, x + 18, y + ry.smash);
    }
    const glow = 0.1 + 0.06 * Math.sin(now * 2 + i);
    ctx.strokeStyle = `rgba(255,107,94,${glow + 0.08})`;
    ctx.strokeRect(x - 2.5, y - 2.5, CW + 5, CH + 5);
  });
}

/** 中文按字符折行 */
function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineH: number): void {
  let line = '';
  let cy = y;
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = ch;
      cy += lineH;
    } else {
      line += ch;
    }
  }
  if (line) ctx.fillText(line, x, cy);
}
