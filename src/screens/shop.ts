/**
 * 遗迹商店（设计文档6.3.3最小版）：金币购买战斗道具，每件限购1，离开后继续前进。
 * 金币来源：战斗胜利；道具在战斗中 [4/5/6] 或点击使用。
 */
import { VIEW_W } from '../ui/stage';
import { SERIF, MONO, GOLD, TEXT, DIM, FAINT, RED, panel, header, backButton, button, footer, diamond, type Hit } from '../ui/widgets';
import { ITEMS } from '../../config/items';
import type { RunState } from '../run/run';
import type { MetaSave } from '../meta/save';

export function drawShop(ctx: CanvasRenderingContext2D, run: RunState, save: MetaSave, now: number): Hit[] {
  header(ctx, '遗 迹 商 店', save.dust);
  const hits: Hit[] = [backButton(ctx, '地图')];

  // 金币
  ctx.textAlign = 'center';
  ctx.font = `bold 15px ${SERIF}`;
  ctx.fillStyle = DIM;
  ctx.fillText('持有金币', VIEW_W / 2 - 56, 117);
  diamond(ctx, VIEW_W / 2 + 18, 111, 8, GOLD, true);
  ctx.font = `bold 18px ${MONO}`;
  ctx.fillStyle = TEXT;
  ctx.fillText(`${run.gold}`, VIEW_W / 2 + 44, 118);
  ctx.font = `12px ${SERIF}`;
  ctx.fillStyle = DIM;
  ctx.fillText('旅途中的补给 · 每件限购 1 · 购买后立即生效（战斗中 [4/5/6] 使用）', VIEW_W / 2, 142);
  ctx.textAlign = 'left';

  const W = 780, x0 = (VIEW_W - W) / 2;
  ITEMS.forEach((it, i) => {
    const y = 178 + i * 128, H = 108;
    const bought = run.shopBought.includes(it.id);
    const afford = run.gold >= it.cost;
    panel(ctx, x0, y, W, H, 0.94);

    // 图标块
    ctx.fillStyle = '#e0a44e';
    ctx.fillRect(x0 + 22, y + 22, 62, 62);
    ctx.font = `bold 32px ${SERIF}`;
    ctx.fillStyle = '#10131c';
    ctx.textAlign = 'center';
    ctx.fillText(it.glyph, x0 + 53, y + 65);
    ctx.textAlign = 'left';

    // 名称 / 持有 / 描述
    ctx.font = `bold 20px ${SERIF}`;
    ctx.fillStyle = TEXT;
    ctx.fillText(it.name, x0 + 104, y + 44);
    const nameW = ctx.measureText(it.name).width;
    const own = run.items[it.id] ?? 0;
    if (own > 0) {
      ctx.font = `11px ${SERIF}`;
      ctx.fillStyle = FAINT;
      ctx.fillText(`持有 ×${own}`, x0 + 104 + nameW + 14, y + 43);
    }
    ctx.font = `12px ${SERIF}`;
    ctx.fillStyle = DIM;
    ctx.fillText(it.desc, x0 + 104, y + 72);

    // 价格
    diamond(ctx, x0 + W - 310, y + 52, 7, GOLD, false);
    ctx.font = `bold 16px ${MONO}`;
    ctx.fillStyle = afford ? GOLD : RED;
    ctx.fillText(`${it.cost}`, x0 + W - 294, y + 58);

    // 购买按钮 / 售罄
    const bx = x0 + W - 190, by = y + 32, bw = 160, bh = 44;
    if (bought) {
      ctx.font = `bold 15px ${SERIF}`;
      ctx.fillStyle = FAINT;
      ctx.textAlign = 'center';
      ctx.fillText('已 售 罄', bx + bw / 2, by + 28);
      ctx.textAlign = 'left';
    } else {
      button(ctx, bx, by, bw, bh, afford ? '购 买' : '金币不足', null, { primary: afford, disabled: !afford });
      hits.push({ x: bx, y: by, w: bw, h: bh, id: `buy:${it.id}` });
    }
  });

  // 离开
  const pulse = Math.sin(now * 2.4) > 0.2;
  button(ctx, VIEW_W / 2 - 110, 610, 220, 48, '离 开 商 店', null, { primary: true, pulse });
  hits.push({ x: VIEW_W / 2 - 110, y: 610, w: 220, h: 48, id: 'leave' });

  footer(ctx, 'Esc 离开商店 · 金币仅本局有效');
  return hits;
}
