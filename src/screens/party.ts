/**
 * 队伍编成：前卫/后备两行卡片，点两名英雄互换位置（前3=前卫）。
 * 星级、技能、入场技全部展现在卡片上。
 */
import { VIEW_W } from '../ui/stage';
import { SERIF, MONO, GOLD, TEXT, DIM, FAINT, RED, CYAN, PURPLE, GREEN, panel, header, backButton, button, footer, stars, diamond, type Hit } from '../ui/widgets';
import { PARTY, SKILLS } from '../../config/battle';
import { COMBO_NAMES, type ComboTag } from '../battle/types';
import { heroLevel, leveledHero } from '../meta/level';
import { traitsOf } from '../battle/traits';
import { TRAIT_TIER_COLORS } from '../../config/traits';
import type { MetaSave } from '../meta/save';
import { CHAR_ANIMS, CHAR_FRAME, frameAt, type Assets } from '../ui/sprites';

const GEM: Record<ComboTag, string> = {
  none: '#3a4050', break: '#ff6b5e', topple: '#e8b34b', launch: '#3fd8c2', smash: '#b48aff',
};

export function drawParty(ctx: CanvasRenderingContext2D, save: MetaSave, assets: Assets, now: number, selected: string | null): Hit[] {
  header(ctx, '队 伍 编 成', save.dust);
  const hits: Hit[] = [backButton(ctx, '大厅')];

  const order = save.partyOrder;
  const CW = 356, CH = 224, GAPX = 30, GAPY = 24;
  const x0 = (VIEW_W - (CW * 3 + GAPX * 2)) / 2;
  const y0 = 108;

  const rowLabels = ['前 卫', '后 备'];
  rowLabels.forEach((label, r) => {
    ctx.font = `12px ${SERIF}`;
    ctx.fillStyle = r === 0 ? GOLD : CYAN;
    ctx.fillText(label, x0, y0 + r * (CH + GAPY) - 8);
  });

  const frame = frameAt(CHAR_ANIMS.idle, now);
  order.slice(0, 6).forEach((id, i) => {
    const cfg = leveledHero(id, save.levels, save.classes[id]);
    if (!cfg) return;
    const lv = heroLevel(save.levels, id).lv;
    const row = i < 3 ? 0 : 1;
    const col = i % 3;
    const x = x0 + col * (CW + GAPX);
    const y = y0 + row * (CH + GAPY);
    const isSel = selected === id;
    hits.push({ x, y, w: CW, h: CH, id: `hero:${id}` });

    panel(ctx, x, y, CW, CH, 0.9);
    if (isSel) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, CW - 2, CH - 2);
    }

    // 槽位签
    ctx.font = `10px ${MONO}`;
    ctx.fillStyle = FAINT;
    ctx.textAlign = 'right';
    ctx.fillText(`#${(i % 3) + 1} ${i < 3 ? 'FRONT' : 'BENCH'}`, x + CW - 12, y + 20);
    ctx.textAlign = 'left';

    // 立绘
    const size = 92;
    ctx.drawImage(
      assets.chars[id],
      frame * CHAR_FRAME, CHAR_ANIMS.idle.row * CHAR_FRAME, CHAR_FRAME, CHAR_FRAME,
      x + 16, y + 26, size, size,
    );
    ctx.strokeStyle = 'rgba(232,179,75,0.2)';
    ctx.strokeRect(x + 16.5, y + 26.5, size - 1, size - 1);

    // 名字/职业/星级
    const tx = x + 124;
    ctx.font = `bold 17px ${SERIF}`;
    ctx.fillStyle = TEXT;
    ctx.fillText(cfg.name, tx, y + 34);
    ctx.font = `12px ${SERIF}`;
    ctx.fillStyle = cfg.color;
    ctx.fillText(cfg.cls, tx, y + 52);
    const clsW = ctx.measureText(cfg.cls).width;
    ctx.font = `bold 11px ${MONO}`;
    ctx.fillStyle = lv > 1 ? GOLD : FAINT;
    ctx.fillText(`Lv.${lv}`, tx + clsW + 8, y + 52);
    stars(ctx, tx, y + 70, save.stars[id] ?? 1, 5, 'left', 12);
    // 特性（取最高档位颜色）
    const tr = traitsOf(cfg);
    if (tr.length > 0) {
      const rank = { normal: 0, rare: 1, legend: 2 } as const;
      const top = tr.reduce((a, b) => (rank[b.tier] > rank[a.tier] ? b : a));
      ctx.font = `10px ${SERIF}`;
      ctx.fillStyle = TRAIT_TIER_COLORS[top.tier];
      ctx.fillText(tr.map(t => `◆${t.name}`).join('  '), tx + 92, y + 70);
    }

    // 数值
    ctx.font = `11px ${MONO}`;
    ctx.fillStyle = DIM;
    ctx.fillText(`HP ${cfg.hp}  攻 ${cfg.atk}  魔 ${cfg.mag}`, tx, y + 92);
    ctx.fillText(`防 ${cfg.def}  抗 ${cfg.res}  速 ${cfg.spd}`, tx, y + 108);

    // 技能
    cfg.skills.forEach((sid, k) => {
      const sk = SKILLS[sid];
      const sy = y + 130 + k * 20;
      if (sk.tag !== 'none') diamond(ctx, x + 21, sy - 4, 5, GEM[sk.tag], false);
      ctx.font = `12px ${SERIF}`;
      ctx.fillStyle = sk.tag !== 'none' ? TEXT : DIM;
      ctx.fillText(sk.name, x + 32, sy);
      ctx.font = `10px ${SERIF}`;
      ctx.fillStyle = FAINT;
      const note = sk.tag !== 'none' ? `${COMBO_NAMES[sk.tag]}段 ${sk.comboPower}` : sk.desc;
      ctx.fillText(note.length > 14 ? note.slice(0, 14) : note, x + 96, sy);
    });

    // 入场技
    const e = cfg.entry;
    ctx.font = `11px ${SERIF}`;
    ctx.fillStyle = FAINT;
    ctx.fillText(`入场「${e.name}」`, x + 16, y + CH - 12);
    if (e.tag !== 'none') {
      diamond(ctx, x + 116, y + CH - 16, 5, GEM[e.tag], false);
      ctx.fillStyle = DIM;
      ctx.fillText(`${COMBO_NAMES[e.tag]}段`, x + 126, y + CH - 12);
    }
    ctx.fillStyle = FAINT;
    ctx.textAlign = 'right';
    ctx.fillText(`攻 ${cfg.basic.power}`, x + CW - 16, y + CH - 12);
    ctx.textAlign = 'left';
  });

  // 底部操作区
  const hintY = y0 + 2 * (CH + GAPY) + 8;
  ctx.font = `13px ${SERIF}`;
  ctx.fillStyle = selected ? GOLD : DIM;
  const sel = selected ? PARTY[selected]?.name ?? '' : '';
  ctx.fillText(
    selected ? `已选中「${sel}」— 点击另一名英雄交换位置` : '点击两名英雄可交换位置（前3名为前卫上场）',
    x0, hintY + 22,
  );
  button(ctx, VIEW_W - 240, hintY + 2, 170, 40, '重置编队', null);
  hits.push({ x: VIEW_W - 240, y: hintY + 2, w: 170, h: 40, id: 'party:reset' });

  footer(ctx, 'Esc 返回大厅 · 编队改动自动保存');
  return hits;
}
