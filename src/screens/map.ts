/**
 * 爬塔路径：左侧塔层进度 + 中央路径卡（战斗/精英/休整/宝箱/决战）+ 底部队伍状态。
 */
import { VIEW_W } from '../ui/stage';
import { SERIF, MONO, GOLD, TEXT, DIM, FAINT, RED, PURPLE, GREEN, panel, header, footer, diamond, type Hit } from '../ui/widgets';
import { TOWER, TOWER_TOTAL, floorEnemy } from '../../config/tower';
import { ENEMIES } from '../../config/enemies';
import { RELICS } from '../../config/relics';
import { PARTY } from '../../config/battle';
import type { NodeKind, RunState } from '../run/run';
import type { MetaSave } from '../meta/save';

const NODE_ACCENT: Record<NodeKind, string> = {
  fight: GOLD, elite: RED, rest: GREEN, treasure: PURPLE, shop: '#e0a44e', event: '#42e2cc', boss: RED,
};

const NODE_TITLE: Record<NodeKind, string> = {
  fight: '战 斗', elite: '精 英 战', rest: '休 整', treasure: '宝 箱', shop: '商 店', event: '圣 殿 奇 遇', boss: '塔 顶 决 战',
};

export function drawMap(ctx: CanvasRenderingContext2D, run: RunState, save: MetaSave, now: number): Hit[] {
  header(ctx, `遗 迹 高 塔 · 第 ${run.floor} / ${TOWER_TOTAL} 层`, save.dust);
  const hits: Hit[] = [];

  // ---------- 左侧：塔层进度（20层时自动紧凑） ----------
  const px = 70, py = 84, pw = 250, ph = 596;
  panel(ctx, px, py, pw, ph);
  const rowH = TOWER_TOTAL <= 10 ? 57 : Math.floor(572 / TOWER_TOTAL);
  const compact = rowH < 40;
  for (let f = TOWER_TOTAL; f >= 1; f--) {
    const y = py + 12 + (TOWER_TOTAL - f) * rowH;
    const isCurrent = f === run.floor;
    const done = f < run.floor;
    const isBoss = f === TOWER_TOTAL;
    const def = TOWER[f - 1];
    const base = ENEMIES[def.enemyId];
    const label = isBoss ? '塔顶决战' : `第 ${f} 层`;
    const sub = done || isCurrent
      ? (def.elite ? `精英·${base.name}` : base.name)
      : '？？？';

    if (isCurrent) {
      ctx.fillStyle = 'rgba(46,38,20,0.85)';
      ctx.fillRect(px + 10, y - 2, pw - 20, compact ? rowH - 2 : 48);
      ctx.strokeStyle = `rgba(232,179,75,${0.4 + 0.3 * Math.sin(now * 3)})`;
      ctx.strokeRect(px + 10.5, y - 1.5, pw - 21, compact ? rowH - 3 : 47);
    }
    const gemColor = isBoss ? RED : done ? 'rgba(232,179,75,0.4)' : isCurrent ? GOLD : '#262b38';
    diamond(ctx, px + (compact ? 26 : 32), y + (compact ? 12 : 20), compact ? 6 : 8, gemColor, isCurrent);
    ctx.font = `bold ${compact ? 12 : isCurrent ? 15 : 13}px ${SERIF}`;
    ctx.fillStyle = isCurrent ? GOLD : done ? DIM : FAINT;
    ctx.fillText(label, px + (compact ? 40 : 50), y + (compact ? 12 : 18));
    ctx.font = `${compact ? 9 : 10}px ${MONO}`;
    ctx.fillStyle = isCurrent ? 'rgba(232,179,75,0.7)' : FAINT;
    ctx.fillText(sub, px + (compact ? 40 : 50), y + (compact ? 22 : 34));
    if (done) {
      ctx.font = `11px ${SERIF}`;
      ctx.fillStyle = 'rgba(111,208,138,0.7)';
      ctx.textAlign = 'right';
      ctx.fillText('✓', px + pw - 18, y + (compact ? 15 : 22));
      ctx.textAlign = 'left';
    }
    if (isCurrent) {
      ctx.font = `${compact ? 10 : 11}px ${SERIF}`;
      ctx.fillStyle = GOLD;
      ctx.textAlign = 'right';
      ctx.fillText('◀ 当前', px + pw - 16, y + (compact ? 15 : 22));
      ctx.textAlign = 'left';
    }
  }

  // ---------- 中央：路径选择 ----------
  const cx = (350 + VIEW_W - 30) / 2; // 中央区域中心
  ctx.textAlign = 'center';
  ctx.font = `bold 20px ${SERIF}`;
  ctx.fillStyle = GOLD;
  ctx.fillText('选 择 前 路', cx, 120);
  ctx.font = `12px ${SERIF}`;
  ctx.fillStyle = DIM;
  ctx.fillText(`战斗胜利后获得遗物三选一 · 第 ${TOWER_TOTAL} 层为最终决战`, cx, 142);
  ctx.textAlign = 'left';

  const nodes = run.nodes;
  const CW = nodes.length === 1 ? 400 : 336;
  const CH = 330;
  const gap = 36;
  const totalW = nodes.length * CW + (nodes.length - 1) * gap;
  const x0 = cx - totalW / 2;
  const y0 = 168;

  nodes.forEach((kind, i) => {
    const x = x0 + i * (CW + gap);
    hits.push({ x, y: y0, w: CW, h: CH, id: `node:${kind}` });
    const accent = NODE_ACCENT[kind];
    panel(ctx, x, y0, CW, CH, 0.92);
    const pulse = 0.3 + 0.25 * Math.sin(now * 2.6 + i * 1.3);
    ctx.strokeStyle = accent;
    ctx.globalAlpha = pulse + 0.25;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y0 + 0.5, CW - 1, CH - 1);
    ctx.globalAlpha = 1;

    drawNodeIcon(ctx, kind, x + CW / 2, y0 + 66, accent, now, i);

    ctx.textAlign = 'center';
    ctx.font = `bold 22px ${SERIF}`;
    ctx.fillStyle = TEXT;
    ctx.fillText(NODE_TITLE[kind], x + CW / 2, y0 + 142);

    const lines = nodeLines(run, kind);
    lines.forEach((l, k) => {
      ctx.font = k === 0 ? `bold 14px ${SERIF}` : `12px ${SERIF}`;
      ctx.fillStyle = k === 0 ? accent : k === lines.length - 1 ? FAINT : DIM;
      ctx.fillText(l, x + CW / 2, y0 + 176 + k * 26);
    });

    ctx.font = `10px ${MONO}`;
    ctx.fillStyle = FAINT;
    ctx.fillText(`快捷键 ${i + 1}`, x + CW / 2, y0 + CH - 16);
    ctx.textAlign = 'left';
  });

  // 放弃按钮
  const abW = 108, abX = cx + totalW / 2 - abW, abY = y0 + CH + 14;
  ctx.fillStyle = 'rgba(20,23,32,0.9)';
  ctx.fillRect(abX, abY, abW, 30);
  ctx.strokeStyle = 'rgba(255,107,94,0.4)';
  ctx.strokeRect(abX + 0.5, abY + 0.5, abW - 1, 29);
  ctx.font = `12px ${SERIF}`;
  ctx.fillStyle = 'rgba(255,107,94,0.8)';
  ctx.textAlign = 'center';
  ctx.fillText('放弃本轮', abX + abW / 2, abY + 20);
  ctx.textAlign = 'left';
  hits.push({ x: abX, y: abY, w: abW, h: 30, id: 'abandon' });

  // ---------- 底部：队伍状态 ----------
  const sx = 350, sy = 552, sw = VIEW_W - 30 - sx, sh = 128;
  panel(ctx, sx, sy, sw, sh);
  ctx.font = `12px ${SERIF}`;
  ctx.fillStyle = DIM;
  ctx.fillText('队 伍 状 态', sx + 18, sy + 24);

  const order = save.partyOrder;
  const cellW = (sw - 200) / 6;
  order.slice(0, 6).forEach((id, i) => {
    const cfg = PARTY[id];
    const x = sx + 18 + i * cellW;
    const max = run.maxHp[id] ?? cfg.hp;
    const hp = run.hp[id] ?? max;
    ctx.font = `11px ${SERIF}`;
    ctx.fillStyle = i < 3 ? TEXT : DIM;
    ctx.fillText(`${cfg.name.split('·')[1] ?? cfg.name}${i < 3 ? '' : ' (备)'}`, x, sy + 52);
    const bw = cellW - 26;
    ctx.fillStyle = 'rgba(10,13,20,0.9)';
    ctx.fillRect(x, sy + 60, bw, 7);
    ctx.fillStyle = hp / max > 0.5 ? GREEN : hp / max > 0.25 ? GOLD : RED;
    ctx.fillRect(x, sy + 60, bw * Math.max(0, Math.min(1, hp / max)), 7);
    ctx.font = `10px ${MONO}`;
    ctx.fillStyle = FAINT;
    ctx.fillText(`${hp}/${max}`, x, sy + 84);
  });

  // 金币
  ctx.font = `12px ${SERIF}`;
  ctx.fillStyle = DIM;
  ctx.fillText(`金币 ${run.gold}`, sx + 18, sy + sh - 20);

  // 遗物清单
  const rx = sx + sw - 178;
  ctx.font = `12px ${SERIF}`;
  ctx.fillStyle = DIM;
  ctx.fillText(`遗物 ×${run.relics.length}`, rx, sy + 24);
  ctx.font = `11px ${SERIF}`;
  ctx.fillStyle = run.relics.length > 0 ? 'rgba(232,179,75,0.75)' : FAINT;
  if (run.relics.length === 0) {
    ctx.fillText('暂无', rx, sy + 46);
  } else {
    const names = run.relics.map(id => RELICS.find(r => r.id === id)?.name ?? id);
    const line1 = names.slice(0, 3).join('、');
    const line2 = names.slice(3).join('、');
    ctx.fillText(line1, rx, sy + 46);
    if (line2) ctx.fillText(line2, rx, sy + 64);
  }

  footer(ctx, '1 / 2 选择路径 · Esc 放弃本轮返回大厅');
  return hits;
}

/** 节点说明文案 */
function nodeLines(run: RunState, kind: NodeKind): string[] {
  const def = TOWER[Math.min(run.floor, TOWER_TOTAL) - 1];
  const base = ENEMIES[def.enemyId];
  const fightName = floorEnemy(run.floor).name;
  switch (kind) {
    case 'fight':
      return [`遭遇 ${fightName}`, '标准战斗', '胜利后遗物三选一', '星尘 +2'];
    case 'elite':
      return [`精英·${base.name}`, '属性强化 · 硬仗', '胜利后遗物四选一', '星尘 +5'];
    case 'rest':
      return ['篝火营地', '全员回复 25% HP', '无战斗 · 直接前进', '休养生息'];
    case 'treasure':
      return ['遗迹宝箱', '随机获得一件遗物', '无战斗 · 直接前进', '可能开出核心遗物'];
    case 'shop':
      return ['补给商人', '用金币购买战斗道具', '无战斗 · 直接前进', `持有金币 ${run.gold}`];
    case 'event':
      return ['圣殿奇遇', '高风险高收益的命运抉择', '无战斗 · 直接前进', '可能获得遗物/金币'];
    case 'boss':
      return [`${fightName}`, '最终试炼 · 击破即登顶', '登顶额外 +20 星尘', '最后一战'];
  }
}

/** 路径卡图标（程序化几何图标） */
function drawNodeIcon(ctx: CanvasRenderingContext2D, kind: NodeKind, x: number, y: number, color: string, now: number, seed: number): void {
  ctx.save();
  ctx.translate(x, y);
  const pulse = 1 + 0.05 * Math.sin(now * 3 + seed);
  ctx.scale(pulse, pulse);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  if (kind === 'fight') {
    // 交叉双剑
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 20, -22); ctx.lineTo(-dir * 18, 20);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(dir * 12, 14); ctx.lineTo(-dir * 2, 26);
      ctx.stroke();
    }
  } else if (kind === 'elite') {
    // 骷髅
    ctx.beginPath(); ctx.arc(0, -6, 20, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(-7, -9, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(7, -9, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-8, 10); ctx.lineTo(-8, 22); ctx.moveTo(0, 12); ctx.lineTo(0, 24); ctx.moveTo(8, 10); ctx.lineTo(8, 22);
    ctx.stroke();
  } else if (kind === 'rest') {
    // 篝火
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.quadraticCurveTo(16, -6, 8, 8);
    ctx.quadraticCurveTo(0, 18, -8, 8);
    ctx.quadraticCurveTo(-16, -6, 0, -26);
    ctx.fill();
    ctx.beginPath(); ctx.moveTo(-22, 22); ctx.lineTo(20, 16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-20, 12); ctx.lineTo(22, 24); ctx.stroke();
  } else if (kind === 'treasure') {
    // 宝箱
    ctx.strokeRect(-22, -6, 44, 26);
    ctx.beginPath(); ctx.moveTo(-22, -6);
    ctx.quadraticCurveTo(0, -30, 22, -6);
    ctx.stroke();
    ctx.fillRect(-4, 4, 8, 10);
  } else if (kind === 'shop') {
    // 钱袋
    ctx.beginPath(); ctx.arc(0, 4, 20, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-10, -14); ctx.quadraticCurveTo(0, -30, 10, -14); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 4, 7, 0, Math.PI * 2); ctx.fill();
  } else {
    // 王冠（决战）
    ctx.beginPath();
    ctx.moveTo(-24, 16); ctx.lineTo(-24, -14); ctx.lineTo(-10, 2); ctx.lineTo(0, -22);
    ctx.lineTo(10, 2); ctx.lineTo(24, -14); ctx.lineTo(24, 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-24, 20, 48, 4);
  }
  ctx.restore();
}
