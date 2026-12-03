/**
 * 场景层渲染（设计规范第2、5节）：远景/中景/舞台/前景 + 光影后处理。
 * 模糊层全部预渲染到离屏canvas，主循环只做drawImage，保证60fps。
 */
import { VIEW_W, VIEW_H, STAGE } from './stage';

export interface SceneLayers {
  far: HTMLCanvasElement;    // L0 远景（已模糊压暗）
  mid: HTMLCanvasElement;    // L1 中景（已模糊）
  floor: HTMLCanvasElement;  // L2 舞台地面
  fore: HTMLCanvasElement;   // L4 前景（已模糊）
}

function offscreen(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

/** 启动时构建一次。dungeonTile为现有占位素材，后续可换手绘透视贴图 */
export function buildScene(dungeonTile: HTMLImageElement): SceneLayers {
  return {
    far: buildFar(dungeonTile),
    mid: buildMid(dungeonTile),
    floor: buildFloor(dungeonTile),
    fore: buildFore(dungeonTile),
  };
}

/** L0：遗迹立柱剪影，模糊4px+压暗（景深远景） */
function buildFar(tile: HTMLImageElement): HTMLCanvasElement {
  const [c, ctx] = offscreen(VIEW_W, VIEW_H);
  // 底色：幽暗渐变
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#05070c');
  g.addColorStop(0.55, '#0d1119');
  g.addColorStop(1, '#0b0e14');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // 立柱剪影（程序化占位，素材阶段替换）
  ctx.filter = 'blur(4px)';
  ctx.fillStyle = '#141a26';
  const cols = [90, 300, 560, 830, 1080];
  for (const x of cols) {
    const w = 54 + (x % 3) * 8;
    ctx.fillRect(x, 30, w, 300);
    ctx.fillRect(x - 10, 20, w + 20, 22);   // 柱头
    ctx.fillRect(x - 8, 310, w + 16, 18);   // 柱础
  }
  // 拱门轮廓
  ctx.strokeStyle = '#1a2233';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(VIEW_W / 2, 190, 240, Math.PI, 0);
  ctx.stroke();
  // 远景窗光（冷青）
  const wg = ctx.createRadialGradient(VIEW_W / 2, 120, 10, VIEW_W / 2, 120, 200);
  wg.addColorStop(0, 'rgba(63,216,194,0.20)');
  wg.addColorStop(1, 'rgba(63,216,194,0)');
  ctx.fillStyle = wg;
  ctx.fillRect(0, 0, VIEW_W, 340);
  ctx.filter = 'none';
  // 压暗40%
  ctx.fillStyle = 'rgba(5,7,12,0.4)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  return c;
}

/** L1：断墙+壁烛台（烛焰光在主循环动态画） */
function buildMid(tile: HTMLImageElement): HTMLCanvasElement {
  const [c, ctx] = offscreen(VIEW_W, VIEW_H);
  ctx.filter = 'blur(1px)';
  // 两侧断墙
  ctx.fillStyle = '#1b2130';
  ctx.fillRect(0, 140, 150, 260);
  ctx.fillRect(VIEW_W - 150, 140, 150, 260);
  // 砖缝
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  for (let y = 160; y < 400; y += 26) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(150, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(VIEW_W - 150, y); ctx.lineTo(VIEW_W, y); ctx.stroke();
  }
  // 垂落锁链
  ctx.strokeStyle = '#2a3245';
  ctx.lineWidth = 3;
  for (const x of [220, 1060]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + 14, 120, x - 6, 230);
    ctx.stroke();
  }
  // 烛台（焰心动态）
  ctx.fillStyle = '#3a3222';
  for (const x of [120, VIEW_W - 120]) {
    ctx.fillRect(x - 5, 236, 10, 34);
    ctx.fillRect(x - 12, 232, 24, 6);
  }
  ctx.filter = 'none';
  return c;
}

/** L2：梯形石砖台面，砖缝透视+边缘高光 */
function buildFloor(tile: HTMLImageElement): HTMLCanvasElement {
  const [c, ctx] = offscreen(VIEW_W, VIEW_H);
  const cx = STAGE.centerX;
  const fL = cx - STAGE.farW / 2, fR = cx + STAGE.farW / 2;
  const nL = cx - STAGE.nearW / 2, nR = cx + STAGE.nearW / 2;
  // 台面主体
  ctx.beginPath();
  ctx.moveTo(fL, STAGE.farY);
  ctx.lineTo(fR, STAGE.farY);
  ctx.lineTo(nR, STAGE.nearY);
  ctx.lineTo(nL, STAGE.nearY);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, STAGE.farY, 0, STAGE.nearY);
  g.addColorStop(0, '#1e2431');
  g.addColorStop(1, '#2b3242');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // 透视砖缝：横缝随纵深加密，纵缝向消失点收拢
  ctx.strokeStyle = 'rgba(10,13,20,0.55)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 7; i++) {
    const t = i / 7;
    const y = STAGE.farY + (STAGE.nearY - STAGE.farY) * t * t; // 二次分布：近处砖更大
    const w = STAGE.farW + (STAGE.nearW - STAGE.farW) * t * t;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, y); ctx.lineTo(cx + w / 2, y);
    ctx.stroke();
  }
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    ctx.beginPath();
    ctx.moveTo(fL + STAGE.farW * u, STAGE.farY);
    ctx.lineTo(nL + STAGE.nearW * u, STAGE.nearY);
    ctx.stroke();
  }
  // 台面中央微光（暖）
  const cg = ctx.createRadialGradient(cx, 400, 30, cx, 400, 380);
  cg.addColorStop(0, 'rgba(232,179,75,0.07)');
  cg.addColorStop(1, 'rgba(232,179,75,0)');
  ctx.fillStyle = cg;
  ctx.fillRect(0, STAGE.farY, VIEW_W, STAGE.nearY - STAGE.farY);
  ctx.restore();
  // 台缘高光+厚度
  ctx.strokeStyle = 'rgba(232,179,75,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(nL, STAGE.nearY); ctx.lineTo(nR, STAGE.nearY);
  ctx.stroke();
  ctx.fillStyle = '#151a24';
  ctx.fillRect(nL, STAGE.nearY, STAGE.nearW, 16);
  return c;
}

/** L4：前景雾带+台缘碎石，模糊2px */
function buildFore(tile: HTMLImageElement): HTMLCanvasElement {
  const [c, ctx] = offscreen(VIEW_W, VIEW_H);
  ctx.filter = 'blur(2px)';
  // 底部雾带
  const g = ctx.createLinearGradient(0, VIEW_H - 190, 0, VIEW_H);
  g.addColorStop(0, 'rgba(8,10,16,0)');
  g.addColorStop(1, 'rgba(8,10,16,0.85)');
  ctx.fillStyle = g;
  ctx.fillRect(0, VIEW_H - 190, VIEW_W, 190);
  // 台缘碎石剪影
  ctx.fillStyle = '#0a0d14';
  ctx.beginPath();
  ctx.moveTo(0, 500); ctx.lineTo(70, 486); ctx.lineTo(130, 505); ctx.lineTo(0, 520);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(VIEW_W, 495); ctx.lineTo(VIEW_W - 90, 482); ctx.lineTo(VIEW_W - 160, 508); ctx.lineTo(VIEW_W, 522);
  ctx.closePath(); ctx.fill();
  ctx.filter = 'none';
  return c;
}

/** 浮尘粒子（L5）：30个，缓慢上飘，加法微光 */
export class Dust {
  private ps: { x: number; y: number; r: number; vy: number; vx: number; a: number }[] = [];
  constructor() {
    for (let i = 0; i < 30; i++) {
      this.ps.push({
        x: Math.random() * VIEW_W,
        y: Math.random() * VIEW_H * 0.75,
        r: 0.6 + Math.random() * 1.8,
        vy: -(2 + Math.random() * 6),
        vx: (Math.random() - 0.5) * 3,
        a: 0.05 + Math.random() * 0.12,
      });
    }
  }
  draw(ctx: CanvasRenderingContext2D, dt: number): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.ps) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y < -5) { p.y = VIEW_H * 0.75; p.x = Math.random() * VIEW_W; }
      ctx.fillStyle = `rgba(232,200,140,${p.a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** 壁烛点光源：暖光径向渐变+烛焰闪烁（±8%强度抖动） */
export function drawCandleLight(ctx: CanvasRenderingContext2D, now: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [i, x] of [120, VIEW_W - 120].entries()) {
    const flicker = 1 + 0.08 * Math.sin(now * 9 + i * 2.7) * Math.sin(now * 5.3 + i);
    const y = 228;
    // 辉光
    const g = ctx.createRadialGradient(x, y, 4, x, y, 220 * flicker);
    g.addColorStop(0, 'rgba(232,179,75,0.30)');
    g.addColorStop(0.25, 'rgba(232,150,60,0.12)');
    g.addColorStop(1, 'rgba(232,150,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 240, y - 240, 480, 480);
    // 焰心
    ctx.fillStyle = `rgba(255,220,150,${0.8 * flicker})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 3.5, 6 * flicker, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** 暗角+冷色统一（最后一道后处理） */
export function drawVignette(ctx: CanvasRenderingContext2D): void {
  const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.45, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  g.addColorStop(0, 'rgba(11,14,20,0)');
  g.addColorStop(1, 'rgba(11,14,20,0.5)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(11,14,20,0.08)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}