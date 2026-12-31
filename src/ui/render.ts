/**
 * HD-2D 3D 舞台桥接层：
 * 把 BattleState / FxLayer 翻译成 3D 舞台所需的单位位姿、动态运镜与 3D 空间技能特效，
 * 并在透明 #fx-layer 上叠加 2D 伤害飘字与四连横幅；所有交互式 HUD 与外壳界面由 DOM 覆盖层渲染。
 */
import type { BattleState, ComboTag, Unit } from '../battle/types';
import { RULES } from '../../config/battle';
import { weakestFront } from '../battle/engine';
import { Assets, CHAR_ANIMS, BOSS_ANIMS, type AnimSpec } from './sprites';
import { FxLayer } from './fx';
import type { FxEvent } from './events';
import { VIEW_W, VIEW_H, unitWorld, bossWorld, posOf } from './stage';
import { biomeForFloor } from './lighting';
import { createStage3D, type Stage3D, type UnitView, type CameraCue } from './scene3d';

export { VIEW_W, VIEW_H, posOf };

export interface RunHud { floor: number; total: number; relicCount: number }

const GEM_HEX: Record<ComboTag, number> = {
  none: 0, break: 0xff6b5e, topple: 0xf0b84c, launch: 0x42e2cc, smash: 0xbf8cff,
};

/** 10 种敌种的 3D 视觉区分表（专属像素精灵保持原色并拉开真实体型层次） */
const ENEMY_LOOK: Record<string, { tint: number; scale: number; spriteScale: number; aura?: number }> = {
  skeleton:   { tint: 0xf0f4ff, scale: 1.00, spriteScale: 1.06 },
  stoneGuard: { tint: 0xc2d1e0, scale: 1.08, spriteScale: 1.24 },
  gargoyle:   { tint: 0xd0b4ff, scale: 0.98, spriteScale: 1.20 },
  wraith:     { tint: 0x90f2eb, scale: 0.96, spriteScale: 1.12, aura: 0x38d9c8 },
  colossus:   { tint: 0xffe0a8, scale: 1.24, spriteScale: 1.42 },
  ironGuard:  { tint: 0xa8c2e8, scale: 1.16, spriteScale: 1.28 },
  wyvern:     { tint: 0x8ef5c6, scale: 1.08, spriteScale: 1.34 },
  lich:       { tint: 0xdda6ff, scale: 1.04, spriteScale: 1.22, aura: 0x9a5cff },
  lavaGolem:  { tint: 0xff9b7a, scale: 1.24, spriteScale: 1.40, aura: 0xff5a2c },
  abyssLord:  { tint: 0xe6a8ff, scale: 1.32, spriteScale: 1.50, aura: 0xb660ff },
};

/** 攻击突进的世界位移（米）：我方向左、Boss 向右 */
const LUNGE_CHAR = -0.75;
const LUNGE_BOSS = 0.85;

const SINGLE_FRAME_ANIM: AnimSpec = { row: 0, frames: 1, fps: 1, loop: false };

let stage: Stage3D | null = null;
let customEnemySprites = new Set<string>();

/** 初始化 3D 舞台。WebGL 不可用时会抛错，由入口显示 */
export async function initStage(canvas: HTMLCanvasElement, assets: Assets): Promise<void> {
  stage?.dispose();
  customEnemySprites = new Set(Object.keys(assets.enemySprites ?? {}));
  stage = await createStage3D(canvas, assets.chars, assets.boss, assets.enemySprites);
}

/** 释放 3D 舞台 */
export function disposeStage(): void {
  stage?.dispose();
  stage = null;
  customEnemySprites.clear();
}

/** 传入归一化指针坐标 [-1, 1]，驱动 3D 镜头微视差 */
export function setStagePointer(nx: number, ny: number): void {
  stage?.setPointer(nx, ny);
}

/** 清理残留 3D 特效（新战斗开始时调用） */
export function clearStageVfx(): void {
  stage?.clearVfx();
}

/** 按楼层切换 3D 场景光影主题（每 5 层一境） */
export function setStageBiome(floor?: number): void {
  stage?.setBiome(biomeForFloor(floor));
}

/** 把战斗事件同步触发为 3D 世界空间特效 */
export function triggerStageVfx(events: FxEvent[], s: BattleState, now: number): void {
  if (!stage) return;
  for (const e of events) {
    if (e.kind === 'damage') {
      if (e.targetId === 'boss') {
        if (e.style === 'magic') {
          stage.spawnVfx('magic', bossWorld(), now, 0xa875ff);
        } else {
          stage.spawnVfx('slash', bossWorld(), now, e.amount > 400 ? 0xffc65c : 0xffe4a0);
        }
      } else {
        const u = s.units.find(x => x.cfg.id === e.targetId);
        if (u) stage.spawnVfx('bossHit', unitWorld(u), now, 0xff6b52);
      }
    } else if (e.kind === 'buff') {
      const u = s.units.find(x => x.cfg.id === e.targetId);
      if (u && u.front) stage.spawnVfx('shield', unitWorld(u), now, 0xf0c265);
    } else if (e.kind === 'heal' && e.amount >= 80) {
      const u = s.units.find(x => x.cfg.id === e.targetId);
      if (u) stage.spawnVfx('heal', unitWorld(u), now);
    } else if (e.kind === 'combo') {
      const col = GEM_HEX[e.tag as ComboTag] || 0xffb84d;
      stage.spawnVfx('combo', bossWorld(), now, col);
    } else if (e.kind === 'smash') {
      stage.spawnVfx('smash', bossWorld(), now, 0xc68aff);
    } else if (e.kind === 'burst') {
      stage.spawnVfx('smash', bossWorld(), now, 0xe8a8ff);
      const u = s.units.find(x => x.cfg.id === e.unitId);
      if (u) stage.spawnVfx('combo', unitWorld(u), now, 0xf5d076);
    }
  }
}

/** 外壳界面背景：活态 3D 黄昏神殿巡航镜头 + 待机小队 */
export function renderShellBackdrop(now: number, partyIds?: string[], showcase?: boolean): void {
  if (!stage) return;
  stage.renderBackdrop(now, partyIds, showcase);
}

/** 战斗画面每帧渲染：3D 舞台 + 透明 2D 飘字/横幅层 */
export function renderBattleStage(fxCtx: CanvasRenderingContext2D, s: BattleState, fx: FxLayer, now: number): void {
  if (!stage) throw new Error('3D 舞台未初始化：请先调用 initStage');
  const shake = fx.shakeOffset(now);
  stage.render(unitViews(s, fx, now), now, { x: shake.dx, y: shake.dy }, fx.zoomPunch(now), cameraCueOf(s, fx, now));
  fxCtx.clearRect(0, 0, VIEW_W, VIEW_H);
  fx.draw(fxCtx, now, VIEW_W);
}

// ---------- L3 单位与动态运镜 ----------

function lungeArc(t: number): number {
  return Math.sin(Math.min(1, Math.max(0, t)) * Math.PI);
}

function cameraCueOf(s: BattleState, fx: FxLayer, now: number): CameraCue {
  if (now - fx.bossAttackStart < 0.65) {
    return { focusX: -1.1, push: s.boss.phase === 2 ? 1.45 : 1.05 };
  }
  for (const t of fx.attackStart.values()) {
    if (now - t < 0.45) return { focusX: -0.45, push: 0.95 };
  }
  if (s.boss.comboState !== 'none') {
    const push = s.boss.comboState === 'launch' ? 1.55 : 0.9;
    return { focusX: -0.68, push };
  }
  if (s.activeUnitId) return { focusX: 0.45, push: 0 };
  return { focusX: 0, push: 0 };
}

function unitViews(s: BattleState, fx: FxLayer, now: number): UnitView[] {
  const views: UnitView[] = [];
  // 顿帧期间冻结动画推进，增强破防/落地追击打击感
  const animNow = fx.isHitstop(now) ? fx.hitstopFrozenAt : now;

  // Boss 单体预告锁定目标（gauge >= 70% 且下一招为单体攻击）
  const nextBossSkill = s.boss.cfg.skills[s.boss.nextSkillIdx];
  const lockTargetId =
    s.result === 'ongoing' && !s.boss.frozen && s.boss.gauge >= RULES.bossPreviewAt && nextBossSkill?.target === 'single'
      ? weakestFront(s)?.cfg.id ?? null
      : null;

  for (const u of s.units) {
    const spec = spriteAnim(u, fx, animNow);
    const attacking = spec === CHAR_ANIMS.attack;
    const hurtUntil = fx.hurtFlash.get(u.cfg.id);
    const hurt = hurtUntil !== undefined && now < hurtUntil;
    const recoil = hurt ? 0.22 * Math.sin(((hurtUntil! - now) / 0.18) * Math.PI) : 0;
    views.push({
      id: u.cfg.id,
      anim: spec,
      elapsed: animNow - animStart(u, fx, spec, animNow),
      facing: -1,
      opacity: u.alive ? (u.front ? 1 : 0.62) : 0.38,
      scale: u.front ? 1 : 0.82,
      anchor: unitWorld(u),
      lungeX: LUNGE_CHAR * (attacking ? lungeArc((animNow - (fx.attackStart.get(u.cfg.id) ?? animNow)) * 3) : 0) + recoil,
      liftY: 0,
      tiltZ: hurt ? -0.14 : 0,
      active: u.cfg.id === s.activeUnitId && s.result === 'ongoing',
      hurt,
      frozen: false,
      auraColor: 0,
      targeted: u.cfg.id === lockTargetId,
    });
  }

  const b = bossAnimOf(s, fx, animNow);
  const bossHurtUntil = fx.hurtFlash.get('boss');
  const bossHurt = bossHurtUntil !== undefined && now < bossHurtUntil;
  const bossRecoil = bossHurt ? -0.26 * Math.sin(((bossHurtUntil! - now) / 0.18) * Math.PI) : 0;

  // 敌种专属 3D 视觉区分：专属高清像素精灵 + 巨躯放大、飞行悬浮、灵体半透幽光与呼吸弹性
  const eid = s.boss.cfg.id;
  const hasSprite = customEnemySprites.has(eid);
  const look = ENEMY_LOOK[eid] ?? { tint: 0xffffff, scale: 1, spriteScale: 1.1 };
  const profile = s.boss.cfg.profile;
  const combo = s.boss.comboState;
  const hoverBase = profile === 'flying'
    ? 0.42 + Math.sin(animNow * 3.1) * 0.14
    : profile === 'spirit' || eid === 'abyssLord'
      ? 0.22 + Math.sin(animNow * 2.3) * 0.10
      : 0;
  const liftY = combo === 'launch' ? 1.38 + Math.sin(animNow * 6) * 0.16 : hoverBase;
  const spiritOpacity = profile === 'spirit' ? 0.84 + 0.1 * Math.sin(animNow * 3.5) : 1;
  const atkElapsed = animNow - fx.bossAttackStart;
  const atkPhase = atkElapsed >= 0 && atkElapsed < 0.48 ? atkElapsed / 0.48 : -1;
  const breath = Math.sin(animNow * 2.7) * 0.028;
  let squashX = 1 - breath * 0.7;
  let squashY = 1 + breath;
  if (atkPhase >= 0) {
    // 攻击前摇压缩 → 猛然前扑伸展
    const strike = Math.sin(atkPhase * Math.PI);
    squashX = 1 + strike * 0.14;
    squashY = 1 - strike * 0.08;
  } else if (bossHurt) {
    squashX = 0.88;
    squashY = 1.12;
  } else if (s.boss.hp <= 0) {
    squashX = 1.12;
    squashY = 0.72;
  }
  const tiltZ = combo === 'topple'
    ? 0.42
    : combo === 'launch'
      ? 0.18 * Math.sin(animNow * 5)
      : combo === 'break'
        ? 0.05 * Math.sin(animNow * 24)
        : bossHurt
          ? 0.12
          : atkPhase >= 0
            ? -0.10 * Math.sin(atkPhase * Math.PI)
            : profile === 'spirit'
              ? 0.04 * Math.sin(animNow * 2.0)
              : 0;

  views.push({
    id: hasSprite ? `boss:${eid}` : 'boss',
    anim: hasSprite ? SINGLE_FRAME_ANIM : b.spec,
    elapsed: hasSprite ? 0 : animNow - b.start,
    facing: 1,
    opacity: s.boss.hp <= 0 ? 0.45 : spiritOpacity,
    scale: hasSprite ? look.spriteScale : look.scale,
    squashX: hasSprite ? squashX : 1,
    squashY: hasSprite ? squashY : 1,
    anchor: bossWorld(),
    lungeX: LUNGE_BOSS * lungeArc((animNow - fx.bossAttackStart) * 3) + bossRecoil,
    liftY,
    tiltZ,
    active: false,
    hurt: bossHurt,
    frozen: s.boss.frozen,
    auraColor: GEM_HEX[combo] || (s.boss.phase === 2 ? 0xff4060 : 0) || look.aura || 0,
    tintColor: hasSprite ? 0xffffff : look.tint,
  });
  return views;
}

function bossAnimOf(s: BattleState, fx: FxLayer, now: number): { spec: AnimSpec; start: number } {
  if (s.boss.hp <= 0) return { spec: BOSS_ANIMS.death, start: now };
  if (now - fx.bossAttackStart < BOSS_ANIMS.attack.frames / BOSS_ANIMS.attack.fps) {
    return { spec: BOSS_ANIMS.attack, start: fx.bossAttackStart };
  }
  const hurt = fx.hurtFlash.get('boss');
  if (hurt !== undefined && now < hurt) return { spec: BOSS_ANIMS.hurt, start: hurt - 0.18 };
  return { spec: BOSS_ANIMS.idle, start: 0 };
}

function spriteAnim(u: Unit, fx: FxLayer, now: number): AnimSpec {
  if (!u.alive) return CHAR_ANIMS.death;
  const atk = fx.attackStart.get(u.cfg.id);
  if (atk !== undefined && now - atk < CHAR_ANIMS.attack.frames / CHAR_ANIMS.attack.fps) return CHAR_ANIMS.attack;
  const hurt = fx.hurtFlash.get(u.cfg.id);
  if (hurt !== undefined && now < hurt) return CHAR_ANIMS.hurt;
  return CHAR_ANIMS.idle;
}

function animStart(u: Unit, fx: FxLayer, spec: AnimSpec, now: number): number {
  if (spec === CHAR_ANIMS.death) return fx.deathStart.get(u.cfg.id) ?? now;
  if (spec === CHAR_ANIMS.attack) return fx.attackStart.get(u.cfg.id) ?? now;
  if (spec === CHAR_ANIMS.hurt) return (fx.hurtFlash.get(u.cfg.id) ?? now) - 0.18;
  return 0;
}
