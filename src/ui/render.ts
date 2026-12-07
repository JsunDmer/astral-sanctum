/**
 * HD-2D战斗场景渲染（docs/battle-scene-design.md）。
 * 分层：远景→中景→舞台→单位(含倒影)→前景→光效→HUD。
 * 逻辑层零依赖：只读BattleState，动画由FxLayer真实时间驱动。
 */
import { RULES, SKILLS, COMBO } from '../../config/battle';
import { ITEMS } from '../../config/items';
import { COMBO_NAMES, PROFILE_NAMES, type BattleState, type ComboTag, type Unit } from '../battle/types';
import { ticksToReady } from '../battle/atb';
import { availableActions } from '../battle/actions';
import { benchOf, unitById } from '../battle/state';
import { breakPowerOf, isStageImmune, nextAdvanceableStage } from '../battle/combo';
import { Assets, CHAR_ANIMS, BOSS_ANIMS, CHAR_FRAME, BOSS_FRAME, frameAt, type AnimSpec } from './sprites';
import { FxLayer } from './fx';
import { VIEW_W, VIEW_H, unitPos, bossPos, posOf, type Projected } from './stage';
import { SceneLayers, Dust, drawCandleLight, drawVignette } from './scene';

export { VIEW_W, VIEW_H, posOf };

export interface Button { x: number; y: number; w: number; h: number; label: string; sub: string; action: 'basic' | 'skill' | 'switch' | 'item'; skillId?: string; itemId?: string; enabled: boolean; highlight: boolean }

/** 段位宝石色（设计规范4.1） */
const GEM: Record<ComboTag, string> = {
  none: '#3a4050', break: '#ff6b5e', topple: '#e8b34b', launch: '#3fd8c2', smash: '#b48aff',
};
const SERIF = '"Noto Serif SC", "Songti SC", "STSong", serif';
const MONO = '"SF Mono", Menlo, monospace';

const CHAR_SCALE = 3.2;
const BOSS_SCALE = 2.9;

const dust = new Dust();
let lastNow = 0;

export interface RunHud { floor: number; total: number; relicCount: number }

export function render(ctx: CanvasRenderingContext2D, s: BattleState, assets: Assets, scene: SceneLayers, fx: FxLayer, now: number, hud?: RunHud): Button[] {
  const dt = Math.min(0.05, now - lastNow || 0.016);
  lastNow = now;
  ctx.imageSmoothingEnabled = false;

  // 震屏+四连zoom punch只作用于场景层
  const { dx, dy } = fx.shakeOffset(now);
  const zoom = fx.zoomPunch(now);
  ctx.save();
  ctx.translate(VIEW_W / 2 + dx, VIEW_H / 2 + dy);
  ctx.scale(zoom, zoom);
  ctx.translate(-VIEW_W / 2, -VIEW_H / 2);
  ctx.drawImage(scene.far, 0, 0);
  ctx.drawImage(scene.mid, 0, 0);
  drawCandleLight(ctx, now);
  ctx.drawImage(scene.floor, 0, 0);
  drawUnits(ctx, s, assets, fx, now);
  drawBoss(ctx, s, assets, fx, now);
  ctx.drawImage(scene.fore, 0, 0);
  dust.draw(ctx, dt);
  ctx.restore();

  drawVignette(ctx);
  if (hud) drawFloorTag(ctx, hud);
  drawBossPanel(ctx, s, now);
  drawTimeline(ctx, s);
  const buttons = drawCommandBar(ctx, s, now);
  drawLog(ctx, s);
  fx.draw(ctx, now, VIEW_W);
  if (s.result !== 'ongoing') drawResult(ctx, s);
  return buttons;
}

// ---------- L3 单位 ----------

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

function drawUnits(ctx: CanvasRenderingContext2D, s: BattleState, assets: Assets, fx: FxLayer, now: number): void {
  // 按纵深排序：远的先画（ painter's algorithm ）
  const ordered = [...s.units].sort((a, b) => unitPos(a).y - unitPos(b).y);
  for (const u of ordered) {
    const p = unitPos(u);
    const benchScale = u.front ? 1 : 0.8;
    const size = CHAR_FRAME * CHAR_SCALE * p.scale * benchScale;
    const img = assets.chars[u.cfg.id];
    const spec = spriteAnim(u, fx, now);
    const frame = frameAt(spec, now - animStart(u, fx, spec, now));
    // 软阴影
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 3, size * 0.30, size * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
    // 地面倒影（8%透明度，垂直翻转）
    if (u.alive && u.front) {
      ctx.save();
      ctx.globalAlpha = 0.08;
      ctx.translate(p.x, p.y + 6);
      ctx.scale(-1, -0.5); // 我方朝左+倒影压缩
      ctx.drawImage(img, frame * CHAR_FRAME, spec.row * CHAR_FRAME, CHAR_FRAME, CHAR_FRAME, -size / 2, 0, size, size);
      ctx.restore();
    }
    ctx.globalAlpha = u.alive ? (u.front ? 1 : 0.55) : 0.4;
    // 攻击突进：我方向左(-x)
    const lunge = spec === CHAR_ANIMS.attack
      ? -Math.sin(Math.min(1, (now - (fx.attackStart.get(u.cfg.id) ?? now)) * 3) * Math.PI) * 30 * p.scale : 0;
    ctx.save();
    ctx.translate(p.x + lunge, p.y - size);
    ctx.scale(-1, 1); // 素材朝右→翻转朝左
    ctx.drawImage(img, frame * CHAR_FRAME, spec.row * CHAR_FRAME, CHAR_FRAME, CHAR_FRAME, -size / 2, 0, size, size);
    ctx.restore();
    // 受击闪白
    const hurt = fx.hurtFlash.get(u.cfg.id);
    if (hurt !== undefined && now < hurt) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#fff';
      ctx.fillRect(p.x - size / 2, p.y - size, size, size);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // 当前行动者：脚下金环（发光）
    if (s.activeUnitId === u.cfg.id) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.7 + 0.3 * Math.sin(now * 5);
      ctx.strokeStyle = `rgba(232,179,75,${pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 3, size * 0.34, size * 0.09, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // 头顶名牌+双条（前卫才显示条）
    if (u.front) {
      const barW = 76 * p.scale;
      ctx.font = `${Math.round(12 * p.scale)}px ${SERIF}`;
      ctx.fillStyle = '#e6e2d6';
      ctx.textAlign = 'center';
      ctx.fillText(u.cfg.name, p.x, p.y - size - 20);
      ctx.textAlign = 'left';
      bar(ctx, p.x - barW / 2, p.y - size - 14, barW, 5, u.hp / u.maxHp, '#6fd08a');
      if (u.alive) bar(ctx, p.x - barW / 2, p.y - size - 7, barW, 3, Math.max(0, u.gauge) / RULES.gaugeMax, '#e8b34b');
    } else {
      ctx.font = '10px sans-serif';
      ctx.fillStyle = 'rgba(180,180,190,0.6)';
      ctx.textAlign = 'center';
      ctx.fillText(u.cfg.name, p.x, p.y - size - 6);
      ctx.textAlign = 'left';
    }
  }
}

function drawBoss(ctx: CanvasRenderingContext2D, s: BattleState, assets: Assets, fx: FxLayer, now: number): void {
  const b = s.boss;
  const p = bossPos();
  const size = BOSS_FRAME * BOSS_SCALE * p.scale;
  let spec = BOSS_ANIMS.idle;
  let start = 0;
  if (b.hp <= 0) { spec = BOSS_ANIMS.death; start = now; }
  else if (now - fx.bossAttackStart < BOSS_ANIMS.attack.frames / BOSS_ANIMS.attack.fps) { spec = BOSS_ANIMS.attack; start = fx.bossAttackStart; }
  else { const hurt = fx.hurtFlash.get('boss'); if (hurt !== undefined && now < hurt) { spec = BOSS_ANIMS.hurt; start = hurt - 0.18; } }
  const frame = frameAt(spec, now - start);
  // 阴影
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 5, size * 0.32, size * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  if (b.frozen) ctx.filter = 'saturate(0.5) brightness(1.2) hue-rotate(160deg)';
  else if (b.cfg.hue) ctx.filter = `hue-rotate(${b.cfg.hue}deg)`;
  // Boss朝右（面向我方），素材本身朝右不翻转；突进+x
  const lunge = spec === BOSS_ANIMS.attack ? Math.sin(Math.min(1, (now - fx.bossAttackStart) * 3) * Math.PI) * 34 : 0;
  ctx.drawImage(assets.boss, frame * BOSS_FRAME, spec.row * BOSS_FRAME, BOSS_FRAME, BOSS_FRAME,
    p.x - size / 2 + lunge, p.y - size, size, size);
  ctx.filter = 'none';
  if (b.frozen) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(p.x, p.y - size / 2, 10, p.x, p.y - size / 2, size * 0.7);
    g.addColorStop(0, 'rgba(63,216,194,0.12)');
    g.addColorStop(1, 'rgba(63,216,194,0)');
    ctx.fillStyle = g;
    ctx.fillRect(p.x - size, p.y - size * 1.5, size * 2, size * 2);
    ctx.restore();
  }
  // 头顶常驻状态签：当前段位/免疫/力竭（面板之外的世界内直观提示）
  const tag = bossHeadline(s);
  if (tag && b.hp > 0) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.font = `bold 18px ${SERIF}`;
    ctx.strokeText(tag.title, p.x, p.y - size - 26);
    ctx.fillStyle = tag.color;
    ctx.fillText(tag.title, p.x, p.y - size - 26);
    ctx.font = `11px ${MONO}`;
    ctx.strokeText(tag.sub, p.x, p.y - size - 10);
    ctx.fillStyle = '#e6e2d6';
    ctx.fillText(tag.sub, p.x, p.y - size - 10);
    ctx.restore();
  }
}

/** Boss头顶状态签内容：段位优先，其次免疫期/力竭期 */
function bossHeadline(s: BattleState): { title: string; sub: string; color: string } | null {
  const b = s.boss;
  const left = Math.max(0, b.comboUntil - s.tick);
  if (b.comboState === 'none') {
    if (isStageImmune(b.cfg, 'break')) return { title: '破防免疫', sub: '无法连携 · 只能硬拼输出', color: '#8ab8d8' };
    if (s.tick < b.immuneUntil) return { title: '连携免疫', sub: `${Math.ceil(b.immuneUntil - s.tick)}t · 只能推进到破防`, color: '#3fd8c2' };
    if (s.tick < b.exhaustUntil) return { title: '力竭', sub: `防御-20% · ${Math.ceil(b.exhaustUntil - s.tick)}t`, color: '#b48aff' };
    return null;
  }
  const title = COMBO_NAMES[b.comboState];
  return { title, sub: `${b.frozen ? '❄ 行动冻结 · ' : ''}剩余 ${left.toFixed(0)}t`, color: GEM[b.comboState] };
}

/** 顶中层数签：第 N/10 层 + 遗物数 */
function drawFloorTag(ctx: CanvasRenderingContext2D, hud: RunHud): void {
  const w = 156, x = (VIEW_W - w) / 2, y = 10;
  panel(ctx, x, y, w, 42);
  ctx.textAlign = 'center';
  ctx.font = `bold 15px ${SERIF}`;
  ctx.fillStyle = '#e8b34b';
  ctx.fillText(`第 ${hud.floor} / ${hud.total} 层`, x + w / 2, y + 20);
  ctx.font = `10px ${MONO}`;
  ctx.fillStyle = hud.relicCount > 0 ? '#c9a06a' : '#5a6070';
  ctx.fillText(hud.relicCount > 0 ? `遗物 ×${hud.relicCount}` : '无 · 遗物', x + w / 2, y + 34);
  ctx.textAlign = 'left';
}

// ---------- L6 HUD ----------

/** 4.1 Boss状态面板：紧贴Boss左侧、与其身体同高，血条/行动槽/四连链/状态签集中在一处 */
function drawBossPanel(ctx: CanvasRenderingContext2D, s: BattleState, now: number): void {
  const b = s.boss;
  const p = bossPos();
  const size = BOSS_FRAME * BOSS_SCALE * p.scale;

  // 状态签先排版（决定面板高度）
  ctx.font = '11px sans-serif';
  const chips: { text: string; color: string }[] = [];
  if (b.cfg.profile && b.cfg.profile !== 'normal') {
    chips.push({ text: PROFILE_NAMES[b.cfg.profile], color: '#c9a06a' });
  }
  for (const t of b.cfg.comboImmune ?? []) {
    chips.push({ text: `${COMBO_NAMES[t]}免疫`, color: GEM[t] });
  }
  if (b.comboState === 'break') {
    chips.push({ text: `破防 防御-${Math.round(COMBO.breakDefDown * 100)}%`, color: GEM.break });
  }
  if (b.comboState === 'topple' || b.comboState === 'launch') chips.push({ text: '受伤+20%', color: GEM.topple });
  if (b.comboState === 'launch') chips.push({ text: '受伤+50%', color: GEM.launch });
  if (b.frozen) chips.push({ text: '❄ 行动冻结', color: '#7ee8d8' });
  if (s.tick < b.immuneUntil) chips.push({ text: `连携免疫 ${Math.ceil(b.immuneUntil - s.tick)}t`, color: '#3fd8c2' });
  if (s.tick < b.exhaustUntil) chips.push({ text: `力竭 防御-20% ${Math.ceil(b.exhaustUntil - s.tick)}t`, color: '#b48aff' });
  if (s.tick < b.defBuffUntil) chips.push({ text: '架势 防御+20%', color: '#e8b34b' });
  if (b.spdMul > 1) chips.push({ text: `狂暴 ×${b.spdMul.toFixed(1)}`, color: '#ff6b5e' });
  if (chips.length === 0) chips.push({ text: '无异常状态', color: '#5a6070' });

  const PAD = 14, W = 316, IW = W - PAD * 2;
  const chipLines: { text: string; color: string; w: number }[][] = [[]];
  let lineW = 0;
  for (const c of chips) {
    const w = ctx.measureText(c.text).width + 12;
    if (lineW + w > IW && chipLines[chipLines.length - 1].length > 0) { chipLines.push([]); lineW = 0; }
    chipLines[chipLines.length - 1].push({ ...c, w });
    lineW += w + 6;
  }
  const H = 182 + chipLines.length * 24;
  const x = Math.max(16, p.x - size / 2 - 14 - W);
  const y = Math.round(p.y - size / 2 - H / 2);
  panel(ctx, x, y, W, H);
  const ix = x + PAD;
  let cy = y + PAD;

  // 名+称号（右端狂暴倍率）
  ctx.font = `bold 22px ${SERIF}`;
  ctx.fillStyle = '#e8b34b';
  ctx.fillText(b.cfg.name, ix, cy + 18);
  const nameW = ctx.measureText(b.cfg.name).width;
  ctx.font = `12px ${SERIF}`;
  ctx.fillStyle = 'rgba(232,179,75,0.55)';
  if (b.cfg.title) ctx.fillText(`· ${b.cfg.title}`, ix + nameW + 8, cy + 17);
  ctx.font = `12px ${MONO}`;
  ctx.fillStyle = '#7a8090';
  ctx.textAlign = 'right';
  ctx.fillText(`速度 ${Math.round(b.cfg.spd * b.spdMul)}`, x + W - PAD, cy + 17);
  ctx.textAlign = 'left';
  cy += 30;

  // 长血条（每10%一刻度）+数值
  const barW = IW - 86;
  panelBar(ctx, ix, cy, barW, 14, b.hp / b.maxHp, '#c0392b', '#e05a4e');
  ctx.strokeStyle = 'rgba(11,14,20,0.6)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 10; i++) {
    ctx.beginPath();
    ctx.moveTo(ix + (barW / 10) * i, cy); ctx.lineTo(ix + (barW / 10) * i, cy + 14);
    ctx.stroke();
  }
  ctx.font = `bold 12px ${MONO}`;
  ctx.fillStyle = '#d8d4c8';
  ctx.fillText(`${Math.ceil(b.hp)}/${b.maxHp}`, ix + barW + 8, cy + 12);
  cy += 22;

  // 行动槽 + 70%预告阈值刻度 + 距行动tick
  const frozen = b.frozen || b.hp <= 0;
  bar(ctx, ix, cy, barW, 6, Math.max(0, b.gauge) / RULES.gaugeMax, frozen ? '#3fd8c2' : '#e8b34b');
  ctx.fillStyle = 'rgba(216,212,200,0.55)';
  ctx.fillRect(ix + barW * RULES.bossPreviewAt / RULES.gaugeMax, cy - 3, 1, 12);
  ctx.font = `bold 12px ${MONO}`;
  ctx.fillStyle = frozen ? '#7ee8d8' : '#e8b34b';
  ctx.fillText(frozen ? '❄ 冻结' : `${ticksToReady(s, b.cfg.id).toFixed(1)}t`, ix + barW + 8, cy + 7);
  cy += 12;

  // 预告签（固定高度，避免面板跳动）
  if (b.gauge >= RULES.bossPreviewAt && s.result === 'ongoing') {
    const skill = b.cfg.skills[b.nextSkillIdx];
    const pulse = 0.6 + 0.4 * Math.sin(now * 8);
    ctx.fillStyle = 'rgba(30,12,12,0.9)';
    ctx.fillRect(ix, cy, barW + 78, 22);
    ctx.strokeStyle = `rgba(255,90,70,${pulse})`;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ix, cy, barW + 78, 22);
    ctx.font = `bold 13px ${SERIF}`;
    ctx.fillStyle = '#ff8a76';
    ctx.fillText(`⚠ 即将发动：${skill.name} · ${skill.target === 'all' ? '全体' : skill.target === 'self' ? '自身' : '单体'}`, ix + 8, cy + 16);
  } else {
    ctx.font = `11px ${SERIF}`;
    ctx.fillStyle = '#5a6070';
    ctx.fillText(s.result === 'ongoing' ? '行动槽达 70% 预告下一技能' : '', ix, cy + 15);
  }
  cy += 26;

  // 四连链标题 + 当前局面一句话
  const tags: ComboTag[] = ['break', 'topple', 'launch', 'smash'];
  const curIdx = tags.indexOf(b.comboState);
  const durations: Record<string, number> = { break: COMBO.breakDuration, topple: COMBO.toppleDuration, launch: COMBO.launchDuration };
  ctx.font = `bold 12px ${SERIF}`;
  ctx.fillStyle = '#8a8f9c';
  ctx.fillText('素质四连', ix, cy + 10);
  ctx.font = `11px ${SERIF}`;
  ctx.textAlign = 'right';
  if (curIdx >= 0) {
    ctx.fillStyle = GEM[b.comboState];
    ctx.fillText(`${COMBO_NAMES[b.comboState]}中${b.frozen ? ' · 行动冻结' : ''} · 剩余 ${Math.max(0, b.comboUntil - s.tick).toFixed(0)}t`, x + W - PAD, cy + 10);
  } else if (s.tick < b.immuneUntil) {
    ctx.fillStyle = '#3fd8c2';
    ctx.fillText('连携免疫中 · 只能推进到破防', x + W - PAD, cy + 10);
  } else if (isStageImmune(b.cfg, 'break')) {
    ctx.fillStyle = '#8ab8d8';
    ctx.fillText('破防免疫 · 无法连携，全力输出', x + W - PAD, cy + 10);
  } else {
    ctx.fillStyle = '#c8ccd6';
    const tough = b.cfg.toughness.break * (s.tick < b.immuneUntil ? 1 + COMBO.immunityToughBonus : 1);
    const remain = Math.max(0, Math.ceil(tough - b.accum.break));
    ctx.fillText(remain > 0 ? `任意攻击累积破防值 · 还差 ${remain}` : '任意攻击累积破防值 · 已满', x + W - PAD, cy + 10);
  }
  ctx.textAlign = 'left';
  cy += 18;

  // 四段：宝石+段名+进度条。当前段=剩余时间，下一段=韧性累积/韧性；免疫段灰显"免疫"
  const adv = nextAdvanceableStage(b);
  const cell = IW / 4;
  tags.forEach((t, i) => {
    const cx = ix + i * cell;
    const reached = curIdx >= 0 && i <= curIdx;
    const current = i === curIdx;
    const next = t === adv && !current;
    const gx = cx + 11, gy = cy + 11;
    if (isStageImmune(b.cfg, t)) {
      diamond(ctx, gx, gy, 9, '#20242e', false);
      ctx.font = `bold 13px ${SERIF}`;
      ctx.fillStyle = '#4a5060';
      ctx.fillText(COMBO_NAMES[t], cx + 24, gy + 5);
      ctx.font = `10px ${MONO}`;
      ctx.fillStyle = '#4a5060';
      ctx.fillText('免疫', cx, cy + 42);
      if (i < 3) {
        ctx.strokeStyle = '#2a2e3a';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx + cell - 9, gy); ctx.lineTo(cx + cell - 3, gy);
        ctx.stroke();
      }
      return;
    }
    if (next && s.result === 'ongoing') {
      ctx.strokeStyle = `rgba(232,179,75,${0.35 + 0.35 * Math.sin(now * 5)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(gx, gy, 15, 0, Math.PI * 2);
      ctx.stroke();
    }
    diamond(ctx, gx, gy, 9, reached ? GEM[t] : '#20242e', current);
    ctx.font = `bold ${current ? 14 : 13}px ${SERIF}`;
    ctx.fillStyle = current ? GEM[t] : reached ? '#8a8f9c' : next ? '#f0ead8' : '#5a6070';
    ctx.fillText(COMBO_NAMES[t], cx + 24, gy + 5);
    const bw = cell - 12;
    let pct = 0, label = '', color = '#3a4050';
    if (current) {
      pct = Math.max(0, b.comboUntil - s.tick) / durations[t];
      label = `剩余 ${Math.max(0, b.comboUntil - s.tick).toFixed(0)}t`;
      color = pct < 0.25 && Math.sin(now * 10) > 0 ? '#ff4040' : GEM[t];
    } else if (next) {
      const key = t as Exclude<ComboTag, 'none'>;
      const tough = b.cfg.toughness[key] * (s.tick < b.immuneUntil ? 1 + COMBO.immunityToughBonus : 1);
      pct = Math.min(1, b.accum[key] / tough);
      label = `${Math.round(b.accum[key])}/${Math.round(tough)}`;
      color = pct > 0 ? GEM[t] : '#3a4050';
    } else if (reached) {
      pct = 1;
      color = 'rgba(232,179,75,0.35)';
    }
    bar(ctx, cx, cy + 24, bw, 6, pct, color);
    if (label) {
      ctx.font = `10px ${MONO}`;
      ctx.fillStyle = '#a0a6b4';
      ctx.fillText(label, cx, cy + 42);
    }
    // 段位连接线
    if (i < 3) {
      ctx.strokeStyle = current || (curIdx >= 0 && i < curIdx) ? 'rgba(232,179,75,0.6)' : '#2a2e3a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx + bw + 3, gy); ctx.lineTo(cx + cell - 3, gy);
      ctx.stroke();
    }
  });
  cy += 46;

  // 状态签（可换行）
  for (const line of chipLines) {
    let cx = ix;
    for (const c of line) {
      ctx.fillStyle = 'rgba(10,13,20,0.9)';
      ctx.fillRect(cx, cy, c.w, 18);
      ctx.strokeStyle = c.color;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      ctx.strokeRect(cx + 0.5, cy + 0.5, c.w - 1, 17);
      ctx.globalAlpha = 1;
      ctx.fillStyle = c.color;
      ctx.font = '11px sans-serif';
      ctx.fillText(c.text, cx + 6, cy + 13);
      cx += c.w + 6;
    }
    cy += 24;
  }
}

/** 4.2 右侧行动顺序轴 */
function drawTimeline(ctx: CanvasRenderingContext2D, s: BattleState): void {
  const x = VIEW_W - 168, y = 26, w = 142;
  const bossId = s.boss.cfg.id;
  const ids = [...s.units.filter(u => u.alive && u.front).map(u => u.cfg.id), bossId];
  const order = ids.map(id => ({ id, t: ticksToReady(s, id) })).sort((a, b) => a.t - b.t);
  const h = 34 + order.length * 34;
  panel(ctx, x, y, w, h);
  ctx.font = `11px ${SERIF}`;
  ctx.fillStyle = '#8a8f9c';
  ctx.fillText('行 动 顺 序', x + 12, y + 20);
  order.forEach((o, i) => {
    const iy = y + 32 + i * 34;
    const isBoss = o.id === bossId;
    const active = i === 0;
    const u = isBoss ? null : unitById(s, o.id);
    const sz = active ? 26 : 22;
    ctx.fillStyle = isBoss ? '#c0392b' : u!.cfg.color;
    ctx.fillRect(x + 12, iy, sz, sz);
    if (active) {
      ctx.strokeStyle = '#e8b34b';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 10, iy - 2, sz + 4, sz + 4);
    }
    ctx.font = `${active ? 'bold ' : ''}11px sans-serif`;
    ctx.fillStyle = active ? '#f0ead8' : '#b8bcc6';
    ctx.fillText(isBoss ? s.boss.cfg.name : u!.cfg.name.split('·')[1] ?? u!.cfg.name, x + 46, iy + 11);
    ctx.font = `10px ${MONO}`;
    ctx.fillStyle = isFinite(o.t) ? '#7a8090' : '#3fd8c2';
    ctx.fillText(isFinite(o.t) ? `${o.t.toFixed(1)}t` : '❄冻结', x + 46, iy + 24);
  });
}

/** 4.3 底部指令区：技能卡 */
function drawCommandBar(ctx: CanvasRenderingContext2D, s: BattleState, now: number): Button[] {
  // 连携点（常驻右下）
  const cpX = VIEW_W - 168, cpY = VIEW_H - 40;
  ctx.font = `11px ${SERIF}`;
  ctx.fillStyle = '#8a8f9c';
  ctx.fillText('连携', cpX, cpY + 4);
  for (let i = 0; i < RULES.comboPointsMax; i++) {
    diamond(ctx, cpX + 44 + i * 26, cpY, 8, i < s.comboPoints ? GEM.smash : '#20242e', i < s.comboPoints);
  }
  if (!s.activeUnitId || s.result !== 'ongoing') return [];
  const u = unitById(s, s.activeUnitId);
  const acts = availableActions(s, s.activeUnitId);
  const nextTag = nextAdvanceableStage(s.boss);
  const breakImmune = isStageImmune(s.boss.cfg, 'break');
  const breakT = s.boss.cfg.toughness.break * (s.tick < s.boss.immuneUntil ? 1 + COMBO.immunityToughBonus : 1);
  const canShatter = (bp: number) => !breakImmune && s.boss.comboState === 'none' && bp > 0 && s.boss.accum.break + bp >= breakT;
  const bpActive = s.boss.comboState === 'none' && !breakImmune; // 破防期间/破防免疫时破防值不累积，卡片不显示+N

  // 当前角色名牌（左下）
  const nx = 36, ny = VIEW_H - 118;
  panel(ctx, nx - 12, ny - 26, 168, 92);
  ctx.font = `bold 16px ${SERIF}`;
  ctx.fillStyle = '#f0ead8';
  ctx.fillText(u.cfg.name, nx, ny - 4);
  ctx.font = `11px ${SERIF}`;
  ctx.fillStyle = '#e8b34b';
  ctx.fillText(u.cfg.cls, nx, ny + 14);
  bar(ctx, nx, ny + 24, 140, 6, u.hp / u.maxHp, '#6fd08a');
  bar(ctx, nx, ny + 34, 140, 4, Math.max(0, u.gauge) / RULES.gaugeMax, '#e8b34b');
  ctx.font = `10px ${MONO}`;
  ctx.fillStyle = '#7a8090';
  ctx.fillText(`HP ${Math.ceil(u.hp)}/${u.maxHp}`, nx, ny + 52);

  // 技能卡
  const buttons: Button[] = [];
  let x = 224;
  const cy = VIEW_H - 128;
  for (const a of acts) {
    let label = '', sub = '', tagMatch = false, shatter = false, skillId: string | undefined, gem: ComboTag = 'none', key = '';
    if (a.type === 'basic') {
      label = '普攻';
      const bp = breakPowerOf(u.cfg.basic.power);
      sub = bpActive ? `轻击 · 破防+${bp}` : '轻击';
      shatter = canShatter(bp);
      key = 'A';
    } else if (a.type === 'skill') {
      skillId = a.skillId;
      const sk = SKILLS[a.skillId];
      label = sk.name;
      gem = sk.tag;
      const isAttack = sk.kind === 'phys' || sk.kind === 'magic';
      const bp = isAttack ? breakPowerOf(sk.power) : 0;
      const stagePart = sk.tag !== 'none' ? `${COMBO_NAMES[sk.tag]}段${sk.comboPower}` : '';
      sub = isAttack
        ? (bpActive && bp > 0
          ? `${stagePart ? `${stagePart} · ` : ''}破防+${bp}`
          : (stagePart || sk.desc.slice(0, 12)))
        : sk.desc.slice(0, 12);
      tagMatch = sk.tag === nextTag && sk.comboPower > 0;
      shatter = canShatter(bp);
      key = String(u.cfg.skills.indexOf(a.skillId) + 1);
    } else {
      const bench = benchOf(s, u)!;
      const e = bench.cfg.entry;
      label = `切换·${bench.cfg.name.split('·')[1] ?? bench.cfg.name}`;
      gem = e.tag;
      const bp = e.power > 0 ? breakPowerOf(e.power) : 0;
      sub = `「${e.name}」${bpActive && bp > 0 ? `破防+${bp}` : ''}`;
      tagMatch = e.tag === nextTag;
      shatter = canShatter(bp);
      key = 'S';
    }
    const highlight = tagMatch || shatter;
    const lift = highlight ? 4 + Math.sin(now * 4) * 1.5 : 0;
    const b: Button = { x, y: cy - lift, w: 158, h: 88, label, sub, action: a.type, skillId, enabled: true, highlight };
    buttons.push(b);
    // 卡面
    ctx.fillStyle = highlight ? 'rgba(46,38,20,0.95)' : 'rgba(20,23,32,0.92)';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = highlight ? '#e8b34b' : '#343a4a';
    ctx.lineWidth = highlight ? 2 : 1;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    // 快捷键角标
    ctx.fillStyle = highlight ? '#e8b34b' : '#4a5060';
    ctx.fillRect(b.x + b.w - 22, b.y, 22, 18);
    ctx.font = `bold 11px ${MONO}`;
    ctx.fillStyle = '#10131c';
    ctx.fillText(key, b.x + b.w - 15, b.y + 13);
    // 段位徽章
    if (gem !== 'none') diamond(ctx, b.x + 16, b.y + 20, 7, GEM[gem], highlight);
    // 技能名（衬线）
    ctx.font = `bold 15px ${SERIF}`;
    ctx.fillStyle = highlight ? '#f5edd8' : '#d8d4c8';
    ctx.fillText(label, b.x + (gem !== 'none' ? 32 : 12), b.y + 26);
    // 描述
    ctx.font = '11px sans-serif';
    ctx.fillStyle = highlight ? '#e8b34b' : '#8a8f9c';
    ctx.fillText(sub, b.x + 12, b.y + 50);
    if (highlight) {
      ctx.font = `10px ${SERIF}`;
      ctx.fillStyle = '#ffd98a';
      ctx.fillText(tagMatch ? '▶ 可推进连携' : '▶ 可触发破防', b.x + 12, b.y + 72);
    }
    x += 170;
  }

  // 道具条（右下，仅显示持有；快捷键 4/5/6）
  const owned = ITEMS.filter(it => (s.items[it.id] ?? 0) > 0);
  owned.forEach((it, i) => {
    const bw = 144, bh = 34;
    const bx = VIEW_W - bw - 12;
    const by = VIEW_H - 184 + i * 40;
    buttons.push({ x: bx, y: by, w: bw, h: bh, label: it.name, sub: '', action: 'item', itemId: it.id, enabled: true, highlight: false });
    ctx.fillStyle = 'rgba(20,23,32,0.92)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = 'rgba(224,164,78,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    ctx.fillStyle = '#e0a44e';
    ctx.fillRect(bx + 6, by + 6, 22, 22);
    ctx.font = `bold 14px ${SERIF}`;
    ctx.fillStyle = '#10131c';
    ctx.textAlign = 'center';
    ctx.fillText(it.glyph, bx + 17, by + 22);
    ctx.textAlign = 'left';
    ctx.font = `bold 12px ${SERIF}`;
    ctx.fillStyle = '#d8d4c8';
    ctx.fillText(it.name, bx + 36, by + 16);
    ctx.font = `10px ${MONO}`;
    ctx.fillStyle = '#8a8f9c';
    ctx.fillText(`×${s.items[it.id]}  [${4 + i}]`, bx + 36, by + 29);
  });
  return buttons;
}

/** 4.4 战斗日志（左上窄条，Boss状态面板上方；旧条目在上、新条目在下） */
function drawLog(ctx: CanvasRenderingContext2D, s: BattleState): void {
  const lines = s.log.slice(-4);
  ctx.font = '12px sans-serif';
  lines.forEach((l, i) => {
    ctx.fillStyle = { player: '#9ecbff', boss: '#ff9e9e', combo: '#e8b34b', system: '#8a8f9c' }[l.kind];
    ctx.globalAlpha = 0.35 + 0.65 * ((i + 1) / lines.length);
    ctx.fillText(`[${l.tick}] ${l.text}`, 24, 28 + i * 17);
    ctx.globalAlpha = 1;
  });
}

function drawResult(ctx: CanvasRenderingContext2D, s: BattleState): void {
  ctx.fillStyle = 'rgba(5,7,12,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = s.result === 'win' ? '#e8b34b' : '#ff6b5e';
  ctx.font = `bold 64px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.fillText(s.result === 'win' ? '勝 利' : '全 滅', VIEW_W / 2, VIEW_H / 2 - 16);
  ctx.font = `15px ${SERIF}`;
  ctx.fillStyle = '#d8d4c8';
  ctx.fillText('战斗结算中……', VIEW_W / 2, VIEW_H / 2 + 36);
  ctx.textAlign = 'left';
}

// ---------- 基础图元 ----------

function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = 'rgba(13,16,24,0.82)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(232,179,75,0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
}

/** 菱形宝石（点亮时带辉光） */
function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, glow: boolean): void {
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

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, pct: number, color: string): void {
  ctx.fillStyle = 'rgba(10,13,20,0.9)';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, pct)), h);
}

function panelBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, pct: number, c1: string, c2: string): void {
  ctx.fillStyle = 'rgba(10,13,20,0.9)';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, c2);
  g.addColorStop(1, c1);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, pct)), h);
  ctx.strokeStyle = 'rgba(232,179,75,0.3)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
}