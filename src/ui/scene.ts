/**
 * 2D 叠加氛围层（极简）：
 * 体积光束、火盆泛光、3D 浮尘/火星与移轴景深均已迁入 WebGL 3D 场景与后处理管线，
 * 本模块仅保留给外壳界面（标题/大厅等）提供极轻微的边缘层次压暗，确保 HUD 清晰可读而不破坏黄昏通透感。
 */
import { VIEW_H, VIEW_W } from './stage';

/** 外壳界面轻柔底幕（仅用于让标题/大厅等纯 UI 页文字更易读，战斗内不额外盖黑） */
export function drawShellTint(ctx: CanvasRenderingContext2D): void {
  const g = ctx.createRadialGradient(
    VIEW_W / 2, VIEW_H * 0.48, VIEW_H * 0.25,
    VIEW_W / 2, VIEW_H * 0.48, VIEW_H * 0.9,
  );
  g.addColorStop(0, 'rgba(18,14,12,0.10)');
  g.addColorStop(1, 'rgba(10,12,18,0.42)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}
