/**
 * 英雄档案详情：从图鉴点入，展示立绘/属性/星级加成/三技能/入场技与一句话档案。
 * 左右箭头或 ←/→ 循环浏览全部英雄，Esc 返回图鉴。
 */
import { VIEW_W, VIEW_H } from '../ui/stage';
import { SERIF, MONO, GOLD, TEXT, DIM, FAINT, GREEN, panel, header, backButton, button, footer, stars, diamond, chip, type Hit } from '../ui/widgets';
import { PARTY, SKILLS } from '../../config/battle';
import { COMBO_NAMES, RARITY_NAMES, RARITY_COLORS, type ComboTag, type SkillConfig } from '../battle/types';
import { traitsOf } from '../battle/traits';
import { TRAIT_TIER_COLORS, TRAIT_TIER_NAMES } from '../../config/traits';
import { STAR_MAX, heroProgress, type MetaSave } from '../meta/save';
import { availableTransfers, heroLevel, leveledHero } from '../meta/level';
import { transfersOf } from '../../config/transfers';
import { GROWTH_LABELS } from '../../config/classes';
import { CHAR_ANIMS, CHAR_FRAME, frameAt, type Assets } from '../ui/sprites';

const GEM: Record<ComboTag, string> = {
  none: '#3a4050', break: '#ff6b5e', topple: '#e8b34b', launch: '#3fd8c2', smash: '#b48aff',
};

export function drawHeroDetail(ctx: CanvasRenderingContext2D, save: MetaSave, heroId: string, now: number, assets: Assets, transferOpen = false): Hit[] {
  const base = PARTY[heroId];
  if (!base) return [];
  const cfg = leveledHero(heroId, save.levels, save.classes[heroId]);
  const prog = heroProgress(save, heroId);
  const gain = heroLevel(save.levels, heroId).gain;
  header(ctx, '英 雄 档 案', save.dust);
  const hits: Hit[] = [backButton(ctx, '图鉴')];

  // 左右切换
  const arrow = (x: number, glyph: string, id: string) => {
    ctx.fillStyle = 'rgba(13,16,24,0.9)';
    ctx.fillRect(x, 312, 42, 88);
    ctx.strokeStyle = 'rgba(232,179,75,0.25)';
    ctx.strokeRect(x + 0.5, 312.5, 41, 87);
    ctx.font = `26px ${SERIF}`;
    ctx.fillStyle = DIM;
    ctx.textAlign = 'center';
    ctx.fillText(glyph, x + 21, 366);
    ctx.textAlign = 'left';
    hits.push({ x, y: 312, w: 42, h: 88, id });
  };
  arrow(14, '‹', 'prev');
  arrow(VIEW_W - 56, '›', 'next');
  const ids = Object.keys(PARTY);
  ctx.font = `12px ${MONO}`;
  ctx.fillStyle = FAINT;
  ctx.textAlign = 'center';
  ctx.fillText(`${ids.indexOf(heroId) + 1} / ${ids.length}`, 272, 646);
  ctx.textAlign = 'left';

  // ── 左栏：立绘 + 身份 ──
  const LX = 70, LY = 84, LW = 404, LH = 536;
  panel(ctx, LX, LY, LW, LH, 0.9);
  const PX = LX + 24, PY = LY + 24, PW = LW - 48, PH = 300;
  const g = ctx.createRadialGradient(PX + PW / 2, PY + PH / 2, 20, PX + PW / 2, PY + PH / 2, PW * 0.7);
  g.addColorStop(0, cfg.color + '33');
  g.addColorStop(1, 'rgba(11,14,20,0)');
  ctx.fillStyle = 'rgba(9,11,18,0.85)';
  ctx.fillRect(PX, PY, PW, PH);
  ctx.fillStyle = g;
  ctx.fillRect(PX, PY, PW, PH);
  ctx.strokeStyle = 'rgba(232,179,75,0.18)';
  ctx.strokeRect(PX + 0.5, PY + 0.5, PW - 1, PH - 1);
  const frame = frameAt(CHAR_ANIMS.idle, now);
  const size = 236;
  ctx.drawImage(
    assets.chars[heroId],
    frame * CHAR_FRAME, CHAR_ANIMS.idle.row * CHAR_FRAME, CHAR_FRAME, CHAR_FRAME,
    PX + (PW - size) / 2, PY + (PH - size) / 2 + 8, size, size,
  );

  const cx = LX + LW / 2;
  ctx.textAlign = 'center';
  ctx.font = `bold 26px ${SERIF}`;
  ctx.fillStyle = TEXT;
  ctx.fillText(cfg.name, cx, PY + PH + 40);

  // 职业 · 稀有度 · 等级（居中混色）
  const clsStr = cfg.cls;
  const lvStr = `  Lv.${prog.lv}`;
  const rarStr = `  ${RARITY_NAMES[cfg.rarity]}`;
  ctx.font = `13px ${SERIF}`;
  const clsW = ctx.measureText(clsStr).width;
  ctx.font = `bold 13px ${MONO}`;
  const lvW = ctx.measureText(lvStr).width;
  ctx.font = `bold 12px ${SERIF}`;
  const rarW = ctx.measureText(rarStr).width;
  const startX = cx - (clsW + lvW + rarW) / 2;
  ctx.textAlign = 'left';
  ctx.font = `13px ${SERIF}`;
  ctx.fillStyle = cfg.color;
  ctx.fillText(clsStr, startX, PY + PH + 62);
  ctx.font = `bold 13px ${MONO}`;
  ctx.fillStyle = GOLD;
  ctx.fillText(lvStr, startX + clsW, PY + PH + 62);
  ctx.font = `bold 12px ${SERIF}`;
  ctx.fillStyle = RARITY_COLORS[cfg.rarity];
  ctx.fillText(rarStr, startX + clsW + lvW, PY + PH + 62);
  ctx.textAlign = 'center';

  // 定位签（居中）
  ctx.font = '11px sans-serif';
  const rw = ctx.measureText(cfg.role).width + 12;
  chip(ctx, cx - rw / 2, PY + PH + 74, cfg.role, '#c9a06a');
  ctx.textAlign = 'center';
  stars(ctx, cx, PY + PH + 112, save.stars[heroId] ?? 1, STAR_MAX, 'center', 18);
  const extra = Math.max(0, (save.stars[heroId] ?? 1) - 1);
  ctx.font = `11px ${MONO}`;
  ctx.fillStyle = extra > 0 ? GOLD : FAINT;
  ctx.fillText(
    extra > 0 ? `星辉加成 全队 HP+${(extra * 1.5).toFixed(1)}% · 攻+${(extra * 1.0).toFixed(1)}%` : '尚未升星 · 重复招募可提升至 5★',
    cx, PY + PH + 134,
  );

  // 经验条
  ctx.font = `10px ${MONO}`;
  ctx.fillStyle = prog.need === 0 ? GOLD : FAINT;
  ctx.fillText(prog.need === 0 ? '经 验 · 已 满 级' : `经 验  ${prog.xp} / ${prog.need}`, cx, PY + PH + 152);
  const barW = 280, barY = PY + PH + 158;
  ctx.fillStyle = 'rgba(10,13,20,0.9)';
  ctx.fillRect(cx - barW / 2, barY, barW, 7);
  ctx.strokeStyle = 'rgba(232,179,75,0.25)';
  ctx.strokeRect(cx - barW / 2 + 0.5, barY + 0.5, barW - 1, 6);
  if (prog.need > 0 && prog.xp > 0) {
    ctx.fillStyle = GOLD;
    ctx.fillRect(cx - barW / 2 + 1, barY + 1, (barW - 2) * Math.min(1, prog.xp / prog.need), 5);
  }

  // 一句话档案（按宽度折行）
  ctx.font = `11px ${SERIF}`;
  ctx.fillStyle = DIM;
  wrapText(ctx, cfg.lore, LX + 28, PY + PH + 188, PW - 20, 18);
  ctx.textAlign = 'left';

  // ── 右栏：属性 + 技能 ──
  const RX = 492, RY = 84, RW = 718, RH = 536;
  panel(ctx, RX, RY, RW, RH, 0.9);
  const stats: [string, number, number][] = [
    ['HP', cfg.hp, gain.hp], ['攻击', cfg.atk, gain.atk], ['魔力', cfg.mag, gain.mag],
    ['防御', cfg.def, gain.def], ['魔防', cfg.res, gain.res], ['速度', cfg.spd, gain.spd],
  ];
  const cellW = (RW - 40) / stats.length;
  stats.forEach(([label, v, g], i) => {
    const x = RX + 20 + i * cellW;
    ctx.textAlign = 'center';
    ctx.font = `11px ${SERIF}`;
    ctx.fillStyle = FAINT;
    ctx.fillText(label, x + cellW / 2, RY + 30);
    ctx.font = `bold 20px ${MONO}`;
    ctx.fillStyle = TEXT;
    ctx.fillText(`${v}`, x + cellW / 2, RY + 58);
    if (g > 0) {
      ctx.font = `9px ${MONO}`;
      ctx.fillStyle = GREEN;
      ctx.fillText(`+${g}`, x + cellW / 2, RY + 72);
    }
    ctx.textAlign = 'left';
    if (i > 0) {
      ctx.strokeStyle = 'rgba(232,179,75,0.10)';
      ctx.beginPath();
      ctx.moveTo(x + 0.5, RY + 22); ctx.lineTo(x + 0.5, RY + 62);
      ctx.stroke();
    }
  });
  const divider = (y: number) => {
    ctx.strokeStyle = 'rgba(232,179,75,0.14)';
    ctx.beginPath();
    ctx.moveTo(RX + 24, y); ctx.lineTo(RX + RW - 24, y);
    ctx.stroke();
  };
  divider(RY + 80);

  // 特性
  ctx.font = `bold 14px ${SERIF}`;
  ctx.fillStyle = GOLD;
  ctx.fillText('特 性', RX + 24, RY + 106);
  ctx.font = `11px ${SERIF}`;
  ctx.fillStyle = FAINT;
  ctx.fillText(`${RARITY_NAMES[cfg.rarity]}英雄 · ${cfg.traits.length} 项被动`, RX + 84, RY + 106);
  traitsOf(cfg).forEach((t, i) => {
    const ty = RY + 122 + i * 34;
    diamond(ctx, RX + 38, ty + 10, 6, TRAIT_TIER_COLORS[t.tier], t.tier === 'legend');
    ctx.font = `bold 14px ${SERIF}`;
    ctx.fillStyle = TEXT;
    ctx.fillText(t.name, RX + 58, ty + 15);
    const nw2 = ctx.measureText(t.name).width;
    chip(ctx, RX + 58 + nw2 + 8, ty + 2, TRAIT_TIER_NAMES[t.tier], TRAIT_TIER_COLORS[t.tier]);
    ctx.font = `11px ${SERIF}`;
    ctx.fillStyle = DIM;
    ctx.fillText(t.desc, RX + 310, ty + 15);
  });
  divider(RY + 186);

  ctx.font = `bold 14px ${SERIF}`;
  ctx.fillStyle = GOLD;
  ctx.fillText('技 能', RX + 24, RY + 210);
  ctx.font = `11px ${SERIF}`;
  ctx.fillStyle = FAINT;
  ctx.fillText('行动后槽值：负数=下次行动更晚', RX + 84, RY + 210);

  const row = (sk: SkillConfig, y: number) => {
    const lit = sk.tag !== 'none';
    diamond(ctx, RX + 38, y + 13, 7, GEM[sk.tag], lit && Math.sin(now * 2.4 + y) > 0.2);
    ctx.font = `bold 16px ${SERIF}`;
    ctx.fillStyle = TEXT;
    ctx.fillText(sk.name, RX + 58, y + 18);
    let cx2 = RX + 58 + ctx.measureText(sk.name).width + 10;
    if (lit) cx2 += chip(ctx, cx2, y + 4, COMBO_NAMES[sk.tag], GEM[sk.tag]) + 6;
    if (sk.bonusVsState) chip(ctx, cx2, y + 4, `克${COMBO_NAMES[sk.bonusVsState]}`, '#c9a06a');
    ctx.font = `12px ${SERIF}`;
    ctx.fillStyle = DIM;
    ctx.fillText(sk.desc, RX + 58, y + 40);
    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = FAINT;
    ctx.fillText(skillMeta(sk), RX + 58, y + 61);
  };

  cfg.skills.forEach((sid, i) => row(SKILLS[sid], RY + 228 + i * 82));
  divider(RY + 470);

  // 入场技
  const entry = cfg.entry;
  ctx.font = `bold 14px ${SERIF}`;
  ctx.fillStyle = GOLD;
  ctx.fillText('入 场 技', RX + 24, RY + 492);
  ctx.font = `11px ${SERIF}`;
  ctx.fillStyle = FAINT;
  ctx.fillText('切换入场时自动释放', RX + 96, RY + 492);
  const ey = RY + 504;
  diamond(ctx, RX + 38, ey + 16, 7, GEM[entry.tag], entry.tag !== 'none');
  ctx.font = `bold 15px ${SERIF}`;
  ctx.fillStyle = TEXT;
  ctx.fillText(entry.name, RX + 58, ey + 22);
  let eX = RX + 58 + ctx.measureText(entry.name).width + 10;
  if (entry.tag !== 'none') eX += chip(ctx, eX, ey + 8, COMBO_NAMES[entry.tag], GEM[entry.tag]) + 6;
  ctx.font = `11px ${MONO}`;
  ctx.fillStyle = FAINT;
  const em: string[] = [];
  if (entry.power > 0) em.push(`威力 ×${entry.power}`);
  if (entry.comboPower > 0) em.push(`连携 P${entry.comboPower}`);
  if (entry.healPct) em.push(`回复 ${Math.round(entry.healPct * 100)}%（全队）`);
  ctx.fillText(em.join(' · '), eX, ey + 22);

  // 转职入口（Lv20 未转职时，右对齐）
  if (availableTransfers(save.levels, save.classes, heroId).length > 0) {
    const bx = RX + RW - 194, by = RY + RH - 58;
    button(ctx, bx, by, 170, 42, '转 职', null, { primary: true });
    ctx.font = `11px ${SERIF}`;
    ctx.fillStyle = DIM;
    ctx.textAlign = 'right';
    ctx.fillText('Lv20 · 二选一', bx - 14, by + 26);
    ctx.textAlign = 'left';
    hits.push({ x: bx, y: by, w: 170, h: 42, id: 'transfer' });
  } else if (save.classes[heroId]) {
    ctx.font = `11px ${SERIF}`;
    ctx.fillStyle = GOLD;
    ctx.textAlign = 'right';
    ctx.fillText(`已转职 · ${save.classes[heroId]}`, RX + RW - 24, RY + RH - 28);
    ctx.textAlign = 'left';
  }

  footer(ctx, '←/→ 切换英雄 · Esc 返回图鉴');
  if (transferOpen) return drawTransferOverlay(ctx, save, heroId, now);
  return hits;
}

/** 转职抉择覆盖层：两条分支卡，点击确认（不可更改） */
function drawTransferOverlay(ctx: CanvasRenderingContext2D, save: MetaSave, heroId: string, now: number): Hit[] {
  const opts = transfersOf(heroId);
  const hits: Hit[] = [];
  ctx.fillStyle = 'rgba(5,7,12,0.9)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = `bold 30px ${SERIF}`;
  ctx.fillStyle = GOLD;
  ctx.fillText('转 职 抉 择', VIEW_W / 2, 112);
  ctx.font = `13px ${SERIF}`;
  ctx.fillStyle = DIM;
  ctx.fillText('Lv20 达成 · 选择一条职业路线（不可更改）', VIEW_W / 2, 142);

  const W = 470, H = 356, GAP = 30;
  const x0 = (VIEW_W - (opts.length * W + (opts.length - 1) * GAP)) / 2;
  const y = 176;
  opts.forEach((opt, i) => {
    const x = x0 + i * (W + GAP);
    panel(ctx, x, y, W, H, 0.96);
    hits.push({ x, y, w: W, h: H, id: `tclass:${opt.id}` });

    ctx.textAlign = 'center';
    ctx.font = `bold 23px ${SERIF}`;
    ctx.fillStyle = TEXT;
    ctx.fillText(opt.name, x + W / 2, y + 42);

    // 路线/定位签（居中）
    ctx.font = '11px sans-serif';
    const w1 = ctx.measureText(opt.line).width + 12;
    const w2 = ctx.measureText(opt.role).width + 12;
    let cx = x + W / 2 - (w1 + w2 + 8) / 2;
    cx += chip(ctx, cx, y + 56, opt.line, '#c9a06a') + 8;
    chip(ctx, cx, y + 56, opt.role, GOLD);

    ctx.font = `12px ${SERIF}`;
    ctx.fillStyle = DIM;
    ctx.fillText(opt.desc, x + W / 2, y + 102);

    // 成长星点
    const cellW = (W - 48) / 6;
    opt.growth.forEach((g, gi) => {
      const gx = x + 24 + gi * cellW;
      ctx.textAlign = 'center';
      ctx.font = `10px ${SERIF}`;
      ctx.fillStyle = FAINT;
      ctx.fillText(GROWTH_LABELS[gi], gx + cellW / 2, y + 126);
      const dotW = 6, gap = 2, total = 5 * dotW + 4 * gap;
      for (let d = 0; d < 5; d++) {
        ctx.fillStyle = d < g ? GOLD : '#242833';
        ctx.fillRect(gx + (cellW - total) / 2 + d * (dotW + gap), y + 134, dotW, 6);
      }
      ctx.textAlign = 'left';
    });

    // 属性重分配
    const MOD_LABELS: [keyof typeof opt.mods, string][] = [
      ['atkPct', '攻'], ['magPct', '魔'], ['spdPct', '速'], ['hpPct', '体'], ['defPct', '防'], ['resPct', '抗'],
    ];
    const modStr = MOD_LABELS
      .filter(([k]) => opt.mods[k])
      .map(([k, label]) => `${label}${(opt.mods[k] ?? 0) > 0 ? '+' : ''}${Math.round((opt.mods[k] ?? 0) * 100)}%`)
      .join('  ');
    ctx.textAlign = 'center';
    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = '#8a8f9c';
    ctx.fillText(`属性重分配  ${modStr}`, x + W / 2, y + 166);

    ctx.strokeStyle = 'rgba(232,179,75,0.16)';
    ctx.beginPath();
    ctx.moveTo(x + 24, y + 184); ctx.lineTo(x + W - 24, y + 184);
    ctx.stroke();

    // 标志技
    const sig = SKILLS[opt.signature];
    ctx.textAlign = 'left';
    ctx.font = `bold 12px ${SERIF}`;
    ctx.fillStyle = GOLD;
    ctx.fillText('标 志 技', x + 24, y + 210);
    diamond(ctx, x + W - 130, y + 214, 6, sig.tag !== 'none' ? GEM[sig.tag] : '#3a4050', sig.tag !== 'none');
    ctx.font = `bold 15px ${SERIF}`;
    ctx.fillStyle = TEXT;
    ctx.fillText(sig.name, x + W - 116, y + 220);
    ctx.font = `12px ${SERIF}`;
    ctx.fillStyle = DIM;
    ctx.fillText(sig.desc, x + 24, y + 240);
    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = FAINT;
    ctx.fillText(skillMeta(sig), x + 24, y + 262);

    const pulse = 0.45 + 0.3 * Math.sin(now * 3 + i);
    ctx.textAlign = 'center';
    ctx.font = `12px ${SERIF}`;
    ctx.fillStyle = `rgba(232,179,75,${pulse})`;
    ctx.fillText('点击选择此路线', x + W / 2, y + H - 20);
    ctx.textAlign = 'left';
  });

  button(ctx, VIEW_W / 2 - 80, 566, 160, 40, '取 消', null);
  hits.push({ x: VIEW_W / 2 - 80, y: 566, w: 160, h: 40, id: 'tclose' });
  footer(ctx, 'Esc 取消 · 转职不可更改');
  return hits;
}

function skillMeta(sk: SkillConfig): string {
  const parts: string[] = [];
  if (sk.power > 0) parts.push(`威力 ×${sk.power}`);
  if (sk.cdTicks > 0) parts.push(`冷却 ${sk.cdTicks}t`);
  if (sk.delay !== 0) parts.push(`行动槽 ${sk.delay > 0 ? '+' : ''}${sk.delay}`);
  if (sk.healPct) parts.push(`回复 ${Math.round(sk.healPct * 100)}%${sk.healAll ? '（全队）' : ''}`);
  return parts.join(' · ');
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
