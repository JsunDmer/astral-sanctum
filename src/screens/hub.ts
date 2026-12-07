/**
 * 大厅：冒险档案（星尘/最佳层/图鉴进度/星辉加成）+ 四个入口。
 */
import { VIEW_W } from '../ui/stage';
import { TOWER_TOTAL } from '../../config/tower';
import { SERIF, MONO, GOLD, TEXT, DIM, FAINT, CYAN, panel, header, backButton, button, footer, stars, type Hit } from '../ui/widgets';
import { starBonusMods, STAR_MAX, defaultOrder, type MetaSave } from '../meta/save';
import { RELICS } from '../../config/relics';
import { ENEMIES } from '../../config/enemies';

export function drawHub(ctx: CanvasRenderingContext2D, save: MetaSave, now: number): Hit[] {
  header(ctx, '冒 险 者 协 会', save.dust);
  const hits: Hit[] = [backButton(ctx, '标题')];

  // 左侧：冒险档案
  const px = 70, py = 100, pw = 330, ph = 500;
  panel(ctx, px, py, pw, ph);
  ctx.font = `bold 16px ${SERIF}`;
  ctx.fillStyle = GOLD;
  ctx.textAlign = 'center';
  ctx.fillText('冒 险 档 案', px + pw / 2, py + 34);
  ctx.textAlign = 'left';
  ctx.strokeStyle = 'rgba(232,179,75,0.22)';
  ctx.beginPath();
  ctx.moveTo(px + 30, py + 50); ctx.lineTo(px + pw - 30, py + 50);
  ctx.stroke();

  // 星尘大数字
  ctx.font = `12px ${SERIF}`;
  ctx.fillStyle = DIM;
  ctx.fillText('星 尘', px + 30, py + 86);
  ctx.font = `bold 34px ${MONO}`;
  ctx.fillStyle = GOLD;
  ctx.fillText(`${save.dust}`, px + 30, py + 126);

  const rows: [string, string][] = [
    ['最佳到达', `第 ${save.bestFloor} 层`],
    ['登顶次数', `${save.clears} 次`],
    ['挑战次数', `${save.runs} 次`],
    ['英雄招募', `${save.pulls} 抽`],
    ['遗物图鉴', `${save.relicsSeen.length} / ${RELICS.length}`],
    ['敌种图鉴', `${save.enemiesSeen.length} / ${Object.keys(ENEMIES).length}`],
  ];
  rows.forEach(([k, v], i) => {
    const y = py + 168 + i * 34;
    ctx.font = `13px ${SERIF}`;
    ctx.fillStyle = DIM;
    ctx.fillText(k, px + 30, y);
    ctx.font = `bold 13px ${MONO}`;
    ctx.fillStyle = TEXT;
    ctx.textAlign = 'right';
    ctx.fillText(v, px + pw - 30, y);
    ctx.textAlign = 'left';
  });

  // 星辉加成
  const bonus = starBonusMods(save);
  ctx.strokeStyle = 'rgba(232,179,75,0.15)';
  ctx.beginPath();
  ctx.moveTo(px + 30, py + 372); ctx.lineTo(px + pw - 30, py + 372);
  ctx.stroke();
  ctx.font = `12px ${SERIF}`;
  ctx.fillStyle = DIM;
  ctx.fillText('星辉加成（英雄星级）', px + 30, py + 400);
  ctx.font = `bold 13px ${MONO}`;
  ctx.fillStyle = bonus.hpPct > 0 ? CYAN : FAINT;
  ctx.fillText(
    bonus.hpPct > 0 ? `HP +${(bonus.hpPct * 100).toFixed(1)}% · 攻/魔 +${(bonus.atkPct * 100).toFixed(1)}%` : '暂无（招募重复英雄提升星级）',
    px + 30, py + 424,
  );
  // 星级一览
  const order = save.partyOrder;
  order.slice(0, 6).forEach((id, i) => {
    stars(ctx, px + 30 + i * 46, py + 464, save.stars[id] ?? 1, STAR_MAX, 'left', 12);
  });

  // 右侧入口
  const x = 460, w = 520;
  button(ctx, x, 118, w, 118, '开 始 爬 塔', `进入遗迹 · 每层选择前路 · 第${TOWER_TOTAL}层塔顶决战`, { primary: true });
  hits.push({ x, y: 118, w, h: 118, id: 'nav:tower' });
  const navs: [string, string, string][] = [
    ['队伍编成', '调整前卫 / 后备顺位', 'nav:party'],
    ['收集图鉴', '英雄 · 遗物 · 敌种', 'nav:collection'],
    ['英雄招募', '消耗星尘 · 提升英雄星级', 'nav:gacha'],
  ];
  navs.forEach(([label, sub, id], i) => {
    const y = 266 + i * 108;
    button(ctx, x, y, w, 92, label, sub);
    hits.push({ x, y, w, h: 92, id });
  });

  // 当前编队速览
  ctx.font = `12px ${SERIF}`;
  ctx.fillStyle = FAINT;
  ctx.fillText(
    `当前编队：前卫 ${save.partyOrder.slice(0, 3).length} 人 · 后备 ${save.partyOrder.slice(3).length} 人（在「队伍编成」中调整）`,
    x, 620,
  );

  footer(ctx, 'Esc 返回标题 · 点击按钮进入');
  void now;
  ctx.textAlign = 'left';
  return hits;
}
