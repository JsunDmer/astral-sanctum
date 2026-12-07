/**
 * 英雄招募：横幅 + 单抽/十连 + 星级总览 + 开卡结果覆盖层。
 */
import { VIEW_W, VIEW_H } from '../ui/stage';
import { SERIF, MONO, GOLD, TEXT, DIM, FAINT, PURPLE, CYAN, panel, header, backButton, button, footer, stars, diamond, type Hit } from '../ui/widgets';
import { PARTY } from '../../config/battle';
import { GACHA, type PullResult } from '../meta/gacha';
import { RARITY_NAMES, RARITY_COLORS } from '../battle/types';
import { STAR_MAX, type MetaSave } from '../meta/save';
import { CHAR_ANIMS, CHAR_FRAME, frameAt, type Assets } from '../ui/sprites';

export interface GachaView {
  results: PullResult[] | null;
  start: number;    // 展示开始时刻
  skipped: boolean; // 点击跳过 → 全部立即可见
}

export const emptyGachaView = (): GachaView => ({ results: null, start: 0, skipped: false });

export function drawGacha(ctx: CanvasRenderingContext2D, save: MetaSave, view: GachaView, now: number, assets: Assets): Hit[] {
  header(ctx, '英 雄 招 募', save.dust);
  const hits: Hit[] = [backButton(ctx, '大厅')];

  // 横幅
  const bx = 70, by = 84, bw = 1140, bh = 236;
  panel(ctx, bx, by, bw, bh, 0.9);
  const g = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
  g.addColorStop(0, 'rgba(96,60,160,0.30)');
  g.addColorStop(0.5, 'rgba(232,179,75,0.10)');
  g.addColorStop(1, 'rgba(63,216,194,0.16)');
  ctx.fillStyle = g;
  ctx.fillRect(bx + 1, by + 1, bw - 2, bh - 2);

  ctx.textAlign = 'center';
  ctx.font = `bold 34px ${SERIF}`;
  ctx.fillStyle = GOLD;
  ctx.fillText('星 辉 祈 愿', VIEW_W / 2, by + 62);
  ctx.font = `13px ${SERIF}`;
  ctx.fillStyle = DIM;
  ctx.fillText('从六位英雄中汲取星辉 · 重复获得提升星级（最高 5★）', VIEW_W / 2, by + 90);

  // 六英雄剪影
  const frame = frameAt(CHAR_ANIMS.idle, now);
  const ids = Object.keys(PARTY);
  ids.forEach((id, i) => {
    const x = bx + bw / 2 - (ids.length * 90) / 2 + i * 90;
    ctx.globalAlpha = 0.20;
    const size = 96;
    ctx.drawImage(
      assets.chars[id],
      frame * CHAR_FRAME, CHAR_ANIMS.idle.row * CHAR_FRAME, CHAR_FRAME, CHAR_FRAME,
      x + (90 - size) / 2, by + bh - 118, size, size,
    );
    ctx.globalAlpha = 1;
    diamond(ctx, x + 45, by + bh - 130, 4, [ '#ff6b5e', '#e8b34b', '#3fd8c2', '#b48aff', '#6fd08a', '#e0a44e' ][i], Math.sin(now * 2 + i) > 0.3);
  });
  ctx.textAlign = 'left';

  // 概率与费用说明
  ctx.font = `12px ${SERIF}`;
  ctx.fillStyle = FAINT;
  ctx.textAlign = 'center';
  ctx.fillText(
    `稀有度加权：普通40% · 稀有40% · 超稀有15% · 传说5% — 每星全队 HP+1.5% 攻+1% · 满5★返还 ${GACHA.overflowDust} 星尘`,
    VIEW_W / 2, 348,
  );
  ctx.textAlign = 'left';

  // 按钮
  const can1 = save.dust >= GACHA.singleCost;
  const can10 = save.dust >= GACHA.tenCost;
  button(ctx, VIEW_W / 2 - 200, 372, 184, 62, '单 抽', `星尘 ${GACHA.singleCost}`, { disabled: !can1 });
  hits.push({ x: VIEW_W / 2 - 200, y: 372, w: 184, h: 62, id: 'pull:1' });
  button(ctx, VIEW_W / 2 + 16, 372, 184, 62, '十 连', `星尘 ${GACHA.tenCost}（9折）`, { primary: true, disabled: !can10 });
  hits.push({ x: VIEW_W / 2 + 16, y: 372, w: 184, h: 62, id: 'pull:10' });

  // 星级总览
  ctx.font = `13px ${SERIF}`;
  ctx.fillStyle = DIM;
  ctx.textAlign = 'center';
  ctx.fillText('英 雄 星 级', VIEW_W / 2, 478);
  const ew = 170, gap = 12;
  const ex0 = (VIEW_W - (ids.length * ew + (ids.length - 1) * gap)) / 2;
  ids.forEach((id, i) => {
    const cfg = PARTY[id];
    const x = ex0 + i * (ew + gap), y = 496;
    panel(ctx, x, y, ew, 118, 0.85);
    ctx.fillStyle = cfg.color;
    ctx.fillRect(x + 14, y + 16, 30, 30);
    ctx.font = `bold 14px ${SERIF}`;
    ctx.fillStyle = TEXT;
    ctx.textAlign = 'left';
    ctx.fillText(cfg.name.split('·')[1] ?? cfg.name, x + 54, y + 32);
    ctx.font = `bold 10px ${MONO}`;
    ctx.fillStyle = RARITY_COLORS[cfg.rarity];
    ctx.textAlign = 'right';
    ctx.fillText(cfg.rarity, x + ew - 10, y + 30);
    ctx.textAlign = 'left';
    ctx.font = `10px ${SERIF}`;
    ctx.fillStyle = FAINT;
    ctx.fillText(cfg.cls, x + 54, y + 48);
    stars(ctx, x + 14, y + 78, save.stars[id] ?? 1, STAR_MAX, 'left', 14);
    ctx.font = `10px ${MONO}`;
    ctx.fillStyle = (save.stars[id] ?? 1) >= STAR_MAX ? GOLD : FAINT;
    ctx.fillText((save.stars[id] ?? 1) >= STAR_MAX ? 'MAX' : `${STAR_MAX - (save.stars[id] ?? 1)} 星可升`, x + 14, y + 102);
  });

  footer(ctx, 'Esc 返回大厅 · 招募结果自动保存');

  if (view.results) drawReveal(ctx, view, now, assets, hits);
  return hits;
}

/** 开卡覆盖层：卡片按时间差依次弹出，可点击跳过 */
function drawReveal(ctx: CanvasRenderingContext2D, view: GachaView, now: number, assets: Assets, hits: Hit[]): void {
  hits.length = 0;
  const rs = view.results!;
  ctx.fillStyle = 'rgba(5,7,12,0.88)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  const t = now - view.start;
  const per = 0.12;
  const revealed = (i: number) => view.skipped || t >= 0.35 + i * per;
  const allDone = view.skipped || t >= 0.35 + rs.length * per + 0.25;

  ctx.textAlign = 'center';
  ctx.font = `bold 26px ${SERIF}`;
  ctx.fillStyle = GOLD;
  ctx.fillText('招 募 结 果', VIEW_W / 2, 120);
  ctx.textAlign = 'left';

  const n = rs.length;
  const single = n === 1;
  const CW = single ? 300 : 168, CH = single ? 380 : 218;
  const cols = single ? 1 : 5;
  const gapX = 16, gapY = 20;
  const totalW = cols * CW + (cols - 1) * gapX;
  const x0 = (VIEW_W - totalW) / 2;
  const rows = Math.ceil(n / cols);
  const y0 = single ? 170 : 190;

  rs.forEach((r, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const x = x0 + col * (CW + gapX);
    const y = y0 + row * (CH + gapY);
    if (!revealed(i)) return;
    // 弹出动画
    const pop = view.skipped ? 1 : Math.min(1, (t - (0.35 + i * per)) / 0.18);
    const sc = 0.7 + 0.3 * pop;
    ctx.save();
    ctx.translate(x + CW / 2, y + CH / 2);
    ctx.scale(sc, sc);
    ctx.translate(-(x + CW / 2), -(y + CH / 2));
    ctx.globalAlpha = pop;

    panel(ctx, x, y, CW, CH, 0.96);
    // 星级光
    const up = r.overflow ? '#8a8f9c' : (r.starAfter >= 4 ? PURPLE : GOLD);
    ctx.strokeStyle = up;
    ctx.globalAlpha = pop * (0.5 + 0.3 * Math.sin(now * 3 + i));
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 1, y + 1, CW - 2, CH - 2);
    ctx.globalAlpha = pop;

    const size = single ? 170 : 96;
    const frame = frameAt(CHAR_ANIMS.idle, now + i);
    const img = assets.chars[r.heroId];
    if (img) {
      ctx.drawImage(
        img,
        frame * CHAR_FRAME, CHAR_ANIMS.idle.row * CHAR_FRAME, CHAR_FRAME, CHAR_FRAME,
        x + (CW - size) / 2, y + (single ? 34 : 16), size, size,
      );
    }
    ctx.textAlign = 'center';
    ctx.font = `bold ${single ? 20 : 14}px ${SERIF}`;
    ctx.fillStyle = TEXT;
    ctx.fillText(r.name, x + CW / 2, y + (single ? 240 : 132));
    const clsFont = `${single ? 12 : 10}px ${SERIF}`;
    const rarTxt = ` · ${RARITY_NAMES[r.rarity]}`;
    ctx.font = clsFont;
    const cw3 = ctx.measureText(r.cls).width;
    const rw3 = ctx.measureText(rarTxt).width;
    const lineX = x + CW / 2 - (cw3 + rw3) / 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = r.color;
    ctx.fillText(r.cls, lineX, y + (single ? 262 : 148));
    ctx.fillStyle = RARITY_COLORS[r.rarity];
    ctx.fillText(rarTxt, lineX + cw3, y + (single ? 262 : 148));
    ctx.textAlign = 'center';
    stars(ctx, x + CW / 2, y + (single ? 296 : 170), r.starAfter, STAR_MAX, 'center', single ? 20 : 13);
    ctx.font = `bold ${single ? 14 : 11}px ${MONO}`;
    if (r.overflow) {
      ctx.fillStyle = DIM;
      ctx.fillText(`满星 · 星尘 +${GACHA.overflowDust}`, x + CW / 2, y + (single ? 332 : 196));
    } else {
      ctx.fillStyle = GOLD;
      ctx.fillText(`★ +1  →  ${r.starAfter} 星`, x + CW / 2, y + (single ? 332 : 196));
    }
    ctx.textAlign = 'left';
    ctx.restore();
  });

  if (allDone) {
    const bw = 200, bx = (VIEW_W - bw) / 2, by = single ? 580 : 640;
    button(ctx, bx, by, bw, 44, '完 成', null, { primary: true });
    hits.push({ x: bx, y: by, w: bw, h: 44, id: 'close' });
  } else {
    ctx.font = `13px ${SERIF}`;
    ctx.fillStyle = `rgba(232,179,75,${0.4 + 0.4 * Math.sin(now * 5)})`;
    ctx.textAlign = 'center';
    ctx.fillText('点击任意处跳过', VIEW_W / 2, VIEW_H - 44);
    ctx.textAlign = 'left';
    hits.push({ x: 0, y: 0, w: VIEW_W, h: VIEW_H, id: 'skip' });
  }
}
