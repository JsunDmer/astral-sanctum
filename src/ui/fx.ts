/**
 * 视觉特效层：伤害飘字、段位横幅、屏幕震动、攻击闪白。
 * 全部由FxEvent驱动，随真实时间衰减，与战斗tick无关（等待模式下特效照常播完）。
 */
import type { FxEvent } from './events';

interface Floater { x: number; y: number; text: string; color: string; born: number; big: boolean }
interface Banner { text: string; color: string; born: number }

const FLOATER_LIFE = 1.1;   // 秒
const BANNER_LIFE = 1.4;
const SHAKE_LIFE = 0.35;

export class FxLayer {
  private floaters: Floater[] = [];
  private banners: Banner[] = [];
  private shakeUntil = 0;
  private shakeAmp = 0;
  private punchUntil = 0;
  /** unitId -> 受击闪白截止时间 */
  readonly hurtFlash = new Map<string, number>();
  /** unitId -> 攻击动画开始时间（真实秒） */
  readonly attackStart = new Map<string, number>();
  bossAttackStart = -99;
  /** unitId -> 死亡动画开始时间 */
  readonly deathStart = new Map<string, number>();

  /** 接收事件；posOf返回目标屏幕坐标 */
  push(events: FxEvent[], now: number, posOf: (id: string) => { x: number; y: number }): void {
    for (const e of events) {
      if (e.kind === 'damage') {
        const p = posOf(e.targetId);
        this.floaters.push({ x: p.x, y: p.y - 40, text: `-${e.amount}`, color: e.targetId === 'boss' ? '#ffd24e' : '#ff6b5e', born: now, big: e.amount > 400 });
        this.hurtFlash.set(e.targetId, now + 0.18);
        if (e.targetId === 'boss' && e.amount > 400) this.shake(now, 5);
      } else if (e.kind === 'heal') {
        const p = posOf(e.targetId);
        this.floaters.push({ x: p.x, y: p.y - 40, text: `+${e.amount}`, color: '#6ee08a', born: now, big: false });
      } else if (e.kind === 'attack') {
        this.attackStart.set(e.unitId, now);
      } else if (e.kind === 'bossAttack') {
        this.bossAttackStart = now;
        this.shake(now, 4);
      } else if (e.kind === 'combo') {
        const names: Record<string, string> = { break: '破 防 !', topple: '倒 地 !', launch: '挑 飞 !' };
        const colors: Record<string, string> = { break: '#ff7a5e', topple: '#ffd24e', launch: '#5eb6ff' };
        this.banners.push({ text: names[e.tag] ?? e.tag, color: colors[e.tag] ?? '#fff', born: now });
      } else if (e.kind === 'smash') {
        this.banners.push({ text: '落 地 追 击 !!', color: '#c98aff', born: now });
        this.shake(now, 12);
        this.punchUntil = now + 0.35; // zoom punch：镜头推近4%再回弹
      } else if (e.kind === 'death') {
        this.deathStart.set(e.unitId, now);
      }
    }
  }

  private shake(now: number, amp: number): void {
    this.shakeUntil = now + SHAKE_LIFE;
    this.shakeAmp = Math.max(this.shakeAmp, amp);
  }

  /** 四连完成时的镜头推近（设计规范：0.2s推近4%再回弹） */
  zoomPunch(now: number): number {
    if (now >= this.punchUntil) return 1;
    const t = 1 - (this.punchUntil - now) / 0.35;
    return 1 + 0.04 * Math.sin(t * Math.PI);
  }

  /** 当前震屏偏移（随时间衰减的随机抖动） */
  shakeOffset(now: number): { dx: number; dy: number } {
    if (now >= this.shakeUntil) { this.shakeAmp = 0; return { dx: 0, dy: 0 }; }
    const k = (this.shakeUntil - now) / SHAKE_LIFE;
    return { dx: (Math.random() - 0.5) * 2 * this.shakeAmp * k, dy: (Math.random() - 0.5) * 2 * this.shakeAmp * k };
  }

  /** 绘制飘字与横幅（在最上层调用） */
  draw(ctx: CanvasRenderingContext2D, now: number, W: number): void {
    this.floaters = this.floaters.filter(f => now - f.born < FLOATER_LIFE);
    for (const f of this.floaters) {
      const t = (now - f.born) / FLOATER_LIFE;
      ctx.globalAlpha = 1 - t * t;
      ctx.font = `bold ${f.big ? 30 : 20}px "PingFang SC", sans-serif`;
      ctx.fillStyle = f.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 3;
      const y = f.y - t * 46;
      ctx.strokeText(f.text, f.x, y);
      ctx.fillText(f.text, f.x, y);
      ctx.globalAlpha = 1;
    }
    this.banners = this.banners.filter(b => now - b.born < BANNER_LIFE);
    for (const b of this.banners) {
      const t = (now - b.born) / BANNER_LIFE;
      const scale = t < 0.15 ? 0.5 + (t / 0.15) * 0.5 : 1;
      ctx.save();
      ctx.translate(W / 2, 170);
      ctx.scale(scale, scale);
      ctx.globalAlpha = t > 0.7 ? (1 - t) / 0.3 : 1;
      ctx.font = 'bold 44px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.lineWidth = 6;
      ctx.strokeText(b.text, 0, 0);
      ctx.fillStyle = b.color;
      ctx.fillText(b.text, 0, 0);
      ctx.restore();
      ctx.textAlign = 'left';
      ctx.globalAlpha = 1;
    }
  }

  reset(): void {
    this.floaters = []; this.banners = [];
    this.hurtFlash.clear(); this.attackStart.clear(); this.deathStart.clear();
    this.bossAttackStart = -99; this.shakeUntil = 0; this.shakeAmp = 0; this.punchUntil = 0;
  }
}