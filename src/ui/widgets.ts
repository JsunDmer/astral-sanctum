/**
 * 外壳界面通用图元：面板/按钮/宝石/星级/页头/背景。
 * 视觉语言与战斗HUD一致（烛金衬线 + 暗底细描边）。
 */
import { VIEW_W, VIEW_H } from './stage';
import { drawCandleLight, drawVignette, Dust, type SceneLayers } from './scene';

export const SERIF = '"Noto Serif SC", "Songti SC", "STSong", serif';
export const MONO = '"SF Mono", Menlo, monospace';

export const GOLD = '#e8b34b';
export const TEXT = '#d8d4c8';
export const DIM = '#8a8f9c';
export const FAINT = '#5a6070';
export const RED = '#ff6b5e';
export const CYAN = '#3fd8c2';
export const PURPLE = '#b48aff';
export const GREEN = '#6fd08a';

export interface Hit { x: number; y: number; w: number; h: number; id: string }

export function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, alpha = 0.82): void {
  ctx.fillStyle = `rgba(13,16,24,${alpha})`;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(232,179,75,0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

/** 菱形宝石（与战斗HUD同款），点亮时带辉光 */
export function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, glow: boolean): void {
  if (glow) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 1, x, y, r * 3);
    g.addColorStop(0, color + '55');
    g.addColorStop(1, color + '00');
    ctx.fillStyle = g;
    ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
    ctx.restore();
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fill();
  if (!glow) {
    ctx.strokeStyle = '#3a4050';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

const shellDust = new Dust();
let shellLast = 0;

/** 外壳背景：远景+中景+烛光+浮尘+暗角（不含舞台与单位） */
export function drawShellBackdrop(ctx: CanvasRenderingContext2D, scene: SceneLayers, now: number): void {
  const dt = Math.min(0.05, now - shellLast || 0.016);
  shellLast = now;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(scene.far, 0, 0);
  ctx.drawImage(scene.mid, 0, 0);
  drawCandleLight(ctx, now);
  shellDust.draw(ctx, dt);
  drawVignette(ctx);
}

/** 顶部页头：暗条 + 中央衬线标题 + 右侧星尘徽章；返回hits由页面自行加 */
export function header(ctx: CanvasRenderingContext2D, title: string, dust: number): void {
  ctx.fillStyle = 'rgba(8,10,16,0.78)';
  ctx.fillRect(0, 0, VIEW_W, 56);
  ctx.strokeStyle = 'rgba(232,179,75,0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 56.5); ctx.lineTo(VIEW_W, 56.5);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = `bold 20px ${SERIF}`;
  ctx.fillStyle = GOLD;
  ctx.fillText(title, VIEW_W / 2, 36);
  ctx.textAlign = 'left';
  diamond(ctx, VIEW_W - 152, 28, 7, GOLD, true);
  ctx.font = `bold 15px ${MONO}`;
  ctx.fillStyle = TEXT;
  ctx.fillText(`${dust}`, VIEW_W - 138, 34);
  ctx.font = `11px ${SERIF}`;
  ctx.fillStyle = DIM;
  ctx.fillText('星尘', VIEW_W - 84, 34);
}

/** 左上返回钮（Esc），draw后把hit加入返回列表 */
export function backButton(ctx: CanvasRenderingContext2D, label = '返回'): Hit {
  const x = 18, y = 14, w = 92, h = 30;
  ctx.fillStyle = 'rgba(20,23,32,0.9)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(232,179,75,0.25)';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.font = `13px ${SERIF}`;
  ctx.fillStyle = DIM;
  ctx.textAlign = 'center';
  ctx.fillText(`‹ ${label}  Esc`, x + w / 2, y + 20);
  ctx.textAlign = 'left';
  return { x, y, w, h, id: 'back' };
}

export interface BtnOpts { primary?: boolean; disabled?: boolean; pulse?: boolean }

/** 按钮：primary为金底深字，其余暗底描边；pulse时金边呼吸 */
export function button(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, label: string, sub: string | null, opts: BtnOpts = {}): void {
  const { primary, disabled, pulse } = opts;
  if (primary) {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, disabled ? '#4a4436' : '#f0c968');
    g.addColorStop(1, disabled ? '#33302a' : '#c9962e');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,235,180,0.5)';
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.fillStyle = disabled ? '#7a766a' : '#181410';
    ctx.font = `bold 20px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + (sub ? h / 2 - 2 : h / 2 + 7));
  } else {
    ctx.fillStyle = 'rgba(20,23,32,0.92)';
    ctx.fillRect(x, y, w, h);
    const glow = pulse ? 0.35 + 0.3 * Math.sin((typeof performance !== 'undefined' ? performance.now() : Date.now()) / 300) : 0;
    ctx.strokeStyle = pulse ? `rgba(232,179,75,${0.3 + glow})` : 'rgba(232,179,75,0.28)';
    ctx.lineWidth = pulse ? 1.5 : 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.fillStyle = disabled ? FAINT : TEXT;
    ctx.font = `bold 18px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + (sub ? h / 2 - 2 : h / 2 + 6));
  }
  if (sub) {
    ctx.font = `11px ${SERIF}`;
    ctx.fillStyle = primary ? (disabled ? '#7a766a' : 'rgba(24,20,16,0.65)') : (disabled ? FAINT : DIM);
    ctx.fillText(sub, x + w / 2, y + h / 2 + 18);
  }
  ctx.textAlign = 'left';
}

/** 星级（★），dim为暗星数 */
export function stars(ctx: CanvasRenderingContext2D, x: number, y: number, n: number, max: number, align: 'left' | 'center' = 'left', size = 13): void {
  ctx.font = `${size}px ${SERIF}`;
  ctx.textAlign = align;
  let cx = x;
  const text = '★'.repeat(n) + '☆'.repeat(Math.max(0, max - n));
  ctx.fillStyle = GOLD;
  ctx.fillText(text, cx, y);
  ctx.textAlign = 'left';
  void cx;
}

/** 底部提示行 */
export function footer(ctx: CanvasRenderingContext2D, text: string): void {
  ctx.font = `12px ${SERIF}`;
  ctx.fillStyle = FAINT;
  ctx.textAlign = 'center';
  ctx.fillText(text, VIEW_W / 2, VIEW_H - 22);
  ctx.textAlign = 'left';
}

/** 小签（彩色描边胶囊文字） */
export function chip(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, color: string): number {
  ctx.font = '11px sans-serif';
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = 'rgba(10,13,20,0.9)';
  ctx.fillRect(x, y, w, 18);
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.55;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 17);
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.fillText(text, x + 6, y + 13);
  return w;
}

let toastText = '';
let toastUntil = 0;

export function showToast(text: string, now: number): void {
  toastText = text;
  toastUntil = now + 2.2;
}

export function drawToast(ctx: CanvasRenderingContext2D, now: number): void {
  if (!toastText || now > toastUntil) return;
  const a = Math.min(1, (toastUntil - now) / 0.4);
  ctx.font = `14px ${SERIF}`;
  const w = ctx.measureText(toastText).width + 44;
  const x = (VIEW_W - w) / 2, y = VIEW_H - 96;
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(13,16,24,0.95)';
  ctx.fillRect(x, y, w, 34);
  ctx.strokeStyle = 'rgba(232,179,75,0.45)';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 33);
  ctx.fillStyle = GOLD;
  ctx.textAlign = 'center';
  ctx.fillText(toastText, VIEW_W / 2, y + 22);
  ctx.textAlign = 'left';
  ctx.globalAlpha = 1;
}
