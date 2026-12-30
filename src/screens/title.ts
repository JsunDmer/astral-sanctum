/**
 * 标题屏：Logo + 素质四连宝石链 + 进入/说明按钮 + 存档摘要。
 */
import { VIEW_W, VIEW_H } from '../ui/stage';
import { TOWER_TOTAL } from '../../config/tower';
import { SERIF, MONO, GOLD, TEXT, DIM, FAINT, panel, diamond, button, footer, type Hit } from '../ui/widgets';
import type { MetaSave } from '../meta/save';

const GEMS = ['#ff6b5e', '#e8b34b', '#3fd8c2', '#b48aff'];

export function drawTitle(ctx: CanvasRenderingContext2D, save: MetaSave, now: number, helpOpen: boolean): Hit[] {
  const hits: Hit[] = [];
  // 标题辉光
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(VIEW_W / 2, 250, 40, VIEW_W / 2, 250, 380);
  glow.addColorStop(0, 'rgba(232,179,75,0.16)');
  glow.addColorStop(1, 'rgba(232,179,75,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW_W, 560);
  ctx.restore();

  // 宝石链（破防→倒地→挑飞→落地）
  ctx.textAlign = 'center';
  GEMS.forEach((c, i) => {
    const x = VIEW_W / 2 - 96 + i * 64;
    const pulse = Math.sin(now * 2.5 + i * 0.9) > 0.2;
    diamond(ctx, x, 368, 11, c, pulse);
    if (i < 3) {
      ctx.strokeStyle = 'rgba(232,179,75,0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 16, 368); ctx.lineTo(x + 48, 368);
      ctx.stroke();
    }
  });

  // 标题（带柔和深色投影，在明亮黄昏石殿上依然清晰锐利）
  ctx.save();
  ctx.shadowColor = 'rgba(12, 8, 6, 0.85)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 3;
  ctx.font = `bold 78px ${SERIF}`;
  ctx.fillStyle = GOLD;
  ctx.fillText('素 质 四 连', VIEW_W / 2, 258);
  ctx.font = `13px ${MONO}`;
  ctx.fillStyle = 'rgba(255,232,178,0.82)';
  ctx.fillText('C H A I N   O F   F O U R', VIEW_W / 2, 292);
  ctx.font = `15px ${SERIF}`;
  ctx.fillStyle = '#efe6d5';
  ctx.fillText('遗 迹 爬 塔', VIEW_W / 2, 322);
  ctx.restore();

  if (!helpOpen) {
    button(ctx, VIEW_W / 2 - 140, 424, 280, 58, '进入游戏', '按 Enter 开始冒险', { primary: true });
    hits.push({ x: VIEW_W / 2 - 140, y: 424, w: 280, h: 58, id: 'enter' });
    button(ctx, VIEW_W / 2 - 140, 498, 280, 42, '操作说明', null);
    hits.push({ x: VIEW_W / 2 - 140, y: 498, w: 280, h: 42, id: 'help' });
  }

  // 存档摘要（暖白字 + 暗底胶囊，确保在阳光石砖上清晰可读）
  const summaryText = `最佳到达 第 ${save.bestFloor} 层 · 登顶 ${save.clears} 次 · 星尘 ${save.dust}`;
  ctx.font = `12px ${SERIF}`;
  const sw = ctx.measureText(summaryText).width + 28;
  panel(ctx, VIEW_W / 2 - sw / 2, 622, sw, 26, 0.72);
  ctx.textAlign = 'center';
  ctx.fillStyle = TEXT;
  ctx.fillText(summaryText, VIEW_W / 2, 639);
  footer(ctx, 'Enter 进入 · 鼠标点击操作');

  if (helpOpen) {
    hits.length = 0;
    hits.push({ x: 0, y: 0, w: VIEW_W, h: VIEW_H, id: 'closeHelp' });
    ctx.fillStyle = 'rgba(5,7,12,0.86)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const w = 660, h = 350, x = (VIEW_W - w) / 2, y = (VIEW_H - h) / 2;
    panel(ctx, x, y, w, h, 0.96);
    ctx.textAlign = 'center';
    ctx.font = `bold 22px ${SERIF}`;
    ctx.fillStyle = GOLD;
    ctx.fillText('操 作 说 明', VIEW_W / 2, y + 42);
    const lines = [
      '战斗：1/2/3 释放技能 · A 普攻 · S 切换后备 · 鼠标可点技能卡',
      '核心循环：任意攻击累积破防值 → 破防后按 倒地 → 挑飞 → 落地 连携输出',
      `爬塔：每层选择前路（战斗 / 精英 / 休整 / 宝箱），第 ${TOWER_TOTAL} 层塔顶决战`,
      '局外：胜利获得星尘，招募英雄提升星级（永久小幅加成）',
      '界面：Enter 确认 · Esc 返回上一级菜单',
    ];
    lines.forEach((l, i) => {
      ctx.font = `14px ${SERIF}`;
      ctx.fillStyle = TEXT;
      ctx.fillText(l, VIEW_W / 2, y + 92 + i * 34);
    });
    ctx.font = `12px ${SERIF}`;
    ctx.fillStyle = `rgba(232,179,75,${0.4 + 0.4 * Math.sin(now * 3)})`;
    ctx.fillText('点击任意处关闭', VIEW_W / 2, y + h - 24);
  }

  ctx.textAlign = 'left';
  return hits;
}
