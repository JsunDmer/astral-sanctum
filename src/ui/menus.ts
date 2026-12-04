/**
 * 层间奖励与Run结算覆盖层（设计文档6.3/6.4的最小版）。
 * 只画HUD层、返回点击热区，不参与战斗渲染。
 */
import { VIEW_W, VIEW_H } from './stage';
import { TOWER_TOTAL } from '../../config/tower';
import { RELICS } from '../../config/relics';
import type { RunState } from '../run/run';
import type { RelicDef } from '../../config/relics';

const SERIF = '"Noto Serif SC", "Songti SC", "STSong", serif';
const MONO = '"SF Mono", Menlo, monospace';

export interface MenuHit { x: number; y: number; w: number; h: number }

function dim(ctx: CanvasRenderingContext2D, alpha: number): void {
  ctx.fillStyle = `rgba(5,7,12,${alpha})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

/** 层间三选一遗物 */
export function drawRewardOverlay(
  ctx: CanvasRenderingContext2D, run: RunState, rewards: RelicDef[], now: number,
): MenuHit[] {
  dim(ctx, 0.78);
  ctx.textAlign = 'center';
  ctx.font = `bold 30px ${SERIF}`;
  ctx.fillStyle = '#e8b34b';
  ctx.fillText(`第 ${run.floor} / ${TOWER_TOTAL} 层突破`, VIEW_W / 2, 180);
  ctx.font = `14px ${SERIF}`;
  ctx.fillStyle = '#8a8f9c';
  ctx.fillText('从战利品中挑选一件遗物（数字键或点击）', VIEW_W / 2, 210);

  const W = 290, H = 200, GAP = 26;
  const totalW = rewards.length * W + (rewards.length - 1) * GAP;
  const x0 = (VIEW_W - totalW) / 2, y = 262;
  const pulse = 0.55 + 0.25 * Math.sin(now * 3.2);
  const hits: MenuHit[] = [];
  rewards.forEach((r, i) => {
    const x = x0 + i * (W + GAP);
    hits.push({ x, y, w: W, h: H });
    // 卡底
    const g = ctx.createLinearGradient(0, y, 0, y + H);
    g.addColorStop(0, 'rgba(22,27,38,0.97)');
    g.addColorStop(1, 'rgba(13,16,24,0.97)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, W, H);
    ctx.strokeStyle = `rgba(232,179,75,${pulse})`;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, W - 1, H - 1);
    // 序号角标
    ctx.font = `bold 13px ${MONO}`;
    ctx.fillStyle = '#c9a06a';
    ctx.textAlign = 'left';
    ctx.fillText(`0${i + 1}`, x + 16, y + 26);
    ctx.textAlign = 'center';
    // 名称与描述
    ctx.font = `bold 22px ${SERIF}`;
    ctx.fillStyle = '#f0ead8';
    ctx.fillText(r.name, x + W / 2, y + 76);
    ctx.strokeStyle = 'rgba(232,179,75,0.25)';
    ctx.beginPath();
    ctx.moveTo(x + 40, y + 96); ctx.lineTo(x + W - 40, y + 96);
    ctx.stroke();
    ctx.font = `13px ${SERIF}`;
    ctx.fillStyle = '#c8ccd6';
    ctx.fillText(r.desc, x + W / 2, y + 128);
    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = '#5a6070';
    ctx.fillText('战 利 品', x + W / 2, y + 172);
  });

  // 已拥有遗物
  if (run.relics.length > 0) {
    const names = run.relics.map(id => RELICS.find(r => r.id === id)?.name ?? id).join('、');
    ctx.font = `12px ${SERIF}`;
    ctx.fillStyle = '#7a8090';
    ctx.fillText(`已拥有：${names}`, VIEW_W / 2, y + H + 40);
  }
  ctx.textAlign = 'left';
  return hits;
}

/** Run结局：登顶或失败。summary为入档结果（星尘/经验收益、新纪录） */
export function drawEndOverlay(
  ctx: CanvasRenderingContext2D, run: RunState,
  summary: { dustGained: number; newBest: boolean; won: boolean; xpGained: number; levelsGained: number },
  now: number,
): MenuHit {
  dim(ctx, 0.85);
  const won = run.phase === 'won';
  ctx.textAlign = 'center';
  ctx.font = `bold 36px ${SERIF}`;
  ctx.fillStyle = won ? '#e8b34b' : '#ff6b5e';
  ctx.fillText(won ? '塔 顶 登 顶 ！' : '挑 战 失 败', VIEW_W / 2, 236);
  ctx.font = `15px ${SERIF}`;
  ctx.fillStyle = '#c8ccd6';
  ctx.fillText(`到达第 ${run.floor} / ${TOWER_TOTAL} 层 · 遗物 ${run.relics.length} 件`, VIEW_W / 2, 278);
  if (run.relics.length > 0) {
    const names = run.relics.map(id => RELICS.find(r => r.id === id)?.name ?? id).join('、');
    ctx.font = `12px ${SERIF}`;
    ctx.fillStyle = '#7a8090';
    ctx.fillText(names, VIEW_W / 2, 306);
  }
  // 星尘/经验收益与新纪录
  ctx.font = `bold 20px ${MONO}`;
  ctx.fillStyle = '#e8b34b';
  ctx.fillText(`星尘 +${summary.dustGained}`, VIEW_W / 2, 358);
  if (summary.xpGained > 0) {
    ctx.font = `bold 15px ${MONO}`;
    ctx.fillStyle = '#6fd08a';
    const up = summary.levelsGained > 0 ? ` · 升级 ×${summary.levelsGained}` : '';
    ctx.fillText(`经验 +${summary.xpGained}${up}`, VIEW_W / 2, 386);
  }
  if (summary.newBest) {
    ctx.font = `bold 14px ${SERIF}`;
    ctx.fillStyle = `rgba(232,179,75,${0.6 + 0.4 * Math.sin(now * 4)})`;
    ctx.fillText('◆ 新 纪 录 ◆', VIEW_W / 2, 414);
  }
  const blink = 0.5 + 0.5 * Math.sin(now * 4);
  ctx.font = `14px ${SERIF}`;
  ctx.fillStyle = `rgba(232,179,75,${0.4 + 0.6 * blink})`;
  ctx.fillText('点击任意处 或按 Enter 返回大厅', VIEW_W / 2, 456);
  ctx.textAlign = 'left';
  return { x: 0, y: 0, w: VIEW_W, h: VIEW_H };
}
