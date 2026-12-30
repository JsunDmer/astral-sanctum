/**
 * 视觉特效层：伤害飘字、素质四连衬线金辉横幅、屏幕震动、攻击闪白与推镜。
 * 全部由 FxEvent 驱动，随真实时间衰减，画在 3D 场景与 DOM HUD 之间的透明 #fx-layer 上。
 */
import type { FxEvent } from './events';

interface Floater { x: number; y: number; text: string; color: string; born: number; big: boolean }
interface Banner { text: string; color: string; born: number }

const FLOATER_LIFE = 1.15;
const BANNER_LIFE = 1.45;
const SHAKE_LIFE = 0.35;
const SERIF = '"Noto Serif SC", "Songti SC", "STSong", serif';
const MONO = '"SF Mono", Menlo, monospace';

export class FxLayer {
  private floaters: Floater[] = [];
  private banners: Banner[] = [];
  private shakeUntil = 0;
  private shakeAmp = 0;
  private punchUntil = 0;
  private hitstopUntil = 0;
  hitstopFrozenAt = 0;
  readonly hurtFlash = new Map<string, number>();
  readonly attackStart = new Map<string, number>();
  bossAttackStart = -99;
  readonly deathStart = new Map<string, number>();

  isHitstop(now: number): boolean {
    return now < this.hitstopUntil;
  }

  private triggerHitstop(now: number, dur: number): void {
    this.hitstopFrozenAt = now;
    this.hitstopUntil = Math.max(this.hitstopUntil, now + dur);
  }

  push(events: FxEvent[], now: number, posOf: (id: string) => { x: number; y: number }): void {
    for (const e of events) {
      if (e.kind === 'damage') {
        const p = posOf(e.targetId);
        const isBoss = e.targetId === 'boss';
        // 对 Boss 的重击自动拆分为 2~3 段错拍斜向连击跳字（总和严格等于真实伤害），打击感更爽脆
        if (isBoss && e.amount >= 320) {
          const hits = e.amount >= 680 ? 3 : 2;
          let rem = e.amount;
          for (let h = 0; h < hits; h++) {
            const isLast = h === hits - 1;
            const part = isLast ? rem : Math.max(1, Math.round(e.amount * (hits === 3 ? (h === 0 ? 0.28 : 0.32) : 0.42)));
            rem -= part;
            const offX = (h - (hits - 1) / 2) * 34 + (Math.random() - 0.5) * 10;
            const offY = -66 - h * 20;
            this.floaters.push({
              x: p.x + offX, y: p.y + offY,
              text: isLast && e.amount >= 680 ? `-${part}!` : `-${part}`,
              color: isLast ? '#ffe794' : '#ffd262',
              born: now + h * 0.085,
              big: isLast && e.amount > 400,
            });
          }
          this.shake(now, e.amount >= 680 ? 8 : 5);
        } else {
          const jitterX = (Math.random() - 0.5) * 34;
          this.floaters.push({
            x: p.x + jitterX, y: p.y - 68,
            text: `-${e.amount}`,
            color: isBoss ? (e.amount > 400 ? '#ffe184' : '#ffd262') : '#ff7b6b',
            born: now, big: e.amount > 400,
          });
          if (isBoss && e.amount > 400) this.shake(now, 5);
        }
        this.hurtFlash.set(e.targetId, now + 0.18);
      } else if (e.kind === 'heal') {
        const p = posOf(e.targetId);
        this.floaters.push({ x: p.x, y: p.y - 64, text: `+${e.amount}`, color: '#7cf09d', born: now, big: false });
      } else if (e.kind === 'attack') {
        this.attackStart.set(e.unitId, now);
      } else if (e.kind === 'bossAttack') {
        this.bossAttackStart = now;
        this.shake(now, 4);
        if (e.skillName) {
          this.banners.push({ text: `⚔ ${e.skillName}`, color: '#ff7b6b', born: now });
        }
      } else if (e.kind === 'combo') {
        const names: Record<string, string> = { break: '破 防 ！', topple: '倒 地 ！', launch: '挑 飞 ！' };
        const colors: Record<string, string> = { break: '#ff7a66', topple: '#f5c762', launch: '#52ebd6' };
        this.banners.push({ text: names[e.tag] ?? e.tag, color: colors[e.tag] ?? '#fff', born: now });
        this.triggerHitstop(now, 0.055);
      } else if (e.kind === 'smash') {
        this.banners.push({ text: '落 地 追 击 ！！', color: '#cf9eff', born: now });
        this.shake(now, 12);
        this.punchUntil = now + 0.35;
        this.triggerHitstop(now, 0.095);
      } else if (e.kind === 'burst') {
        this.banners.push({ text: '✦ 星 辉 连 携 ！', color: '#e4b8ff', born: now });
        this.shake(now, 7);
        this.punchUntil = now + 0.28;
        this.triggerHitstop(now, 0.06);
      } else if (e.kind === 'death') {
        this.deathStart.set(e.unitId, now);
      }
    }
  }

  private shake(now: number, amp: number): void {
    this.shakeUntil = now + SHAKE_LIFE;
    this.shakeAmp = Math.max(this.shakeAmp, amp);
  }

  zoomPunch(now: number): number {
    if (now >= this.punchUntil) return 1;
    const t = 1 - (this.punchUntil - now) / 0.35;
    return 1 + 0.04 * Math.sin(t * Math.PI);
  }

  shakeOffset(now: number): { dx: number; dy: number } {
    if (now >= this.shakeUntil) { this.shakeAmp = 0; return { dx: 0, dy: 0 }; }
    const k = (this.shakeUntil - now) / SHAKE_LIFE;
    return { dx: (Math.random() - 0.5) * 2 * this.shakeAmp * k, dy: (Math.random() - 0.5) * 2 * this.shakeAmp * k };
  }

  draw(ctx: CanvasRenderingContext2D, now: number, W: number): void {
    this.floaters = this.floaters.filter(f => now - f.born < FLOATER_LIFE);
    for (const f of this.floaters) {
      if (now < f.born) continue;
      const t = (now - f.born) / FLOATER_LIFE;
      const pop = t < 0.14 ? 0.65 + (t / 0.14) * 0.5 : 1 + Math.max(0, 0.15 * (1 - (t - 0.14) * 5));
      ctx.save();
      ctx.translate(f.x, f.y - t * 52);
      ctx.scale(pop, pop);
      ctx.globalAlpha = Math.max(0, 1 - t * t);
      ctx.textAlign = 'center';
      ctx.font = `bold ${f.big ? 34 : 23}px ${MONO}`;
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 8;
      ctx.strokeStyle = 'rgba(12,10,8,0.92)';
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }

    this.banners = this.banners.filter(b => now - b.born < BANNER_LIFE);
    for (const b of this.banners) {
      const t = (now - b.born) / BANNER_LIFE;
      const scale = t < 0.14 ? 0.55 + (t / 0.14) * 0.5 : 1;
      const alpha = t > 0.72 ? (1 - t) / 0.28 : 1;
      ctx.save();
      ctx.translate(W / 2, 232);
      ctx.scale(scale, scale);
      ctx.globalAlpha = Math.max(0, alpha);

      // 古典暗金斜光横带
      const bg = ctx.createLinearGradient(-260, 0, 260, 0);
      bg.addColorStop(0, 'rgba(12,14,22,0)');
      bg.addColorStop(0.25, 'rgba(12,14,22,0.78)');
      bg.addColorStop(0.75, 'rgba(12,14,22,0.78)');
      bg.addColorStop(1, 'rgba(12,14,22,0)');
      ctx.fillStyle = bg;
      ctx.fillRect(-260, -34, 520, 56);

      ctx.strokeStyle = b.color;
      ctx.globalAlpha = Math.max(0, alpha * 0.65);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-200, -34); ctx.lineTo(200, -34);
      ctx.moveTo(-200, 22); ctx.lineTo(200, 22);
      ctx.stroke();

      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `bold 42px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 16;
      ctx.strokeStyle = 'rgba(10,8,6,0.92)';
      ctx.lineWidth = 6;
      ctx.strokeText(b.text, 0, 10);
      ctx.fillStyle = b.color;
      ctx.fillText(b.text, 0, 10);
      ctx.restore();
    }
  }

  reset(): void {
    this.floaters = []; this.banners = [];
    this.hurtFlash.clear(); this.attackStart.clear(); this.deathStart.clear();
    this.bossAttackStart = -99; this.shakeUntil = 0; this.shakeAmp = 0; this.punchUntil = 0;
    this.hitstopUntil = 0; this.hitstopFrozenAt = 0;
  }
}
