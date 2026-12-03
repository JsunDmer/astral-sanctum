import { describe, it, expect } from 'vitest';
import { project, unitPos, bossPos, STAGE, VIEW_W } from '../src/ui/stage';
import { createBattle, unitById } from '../src/battle/state';
import { PARTY } from '../config/battle';
import { ENEMIES } from '../config/enemies';

const BOSS = ENEMIES.ironGuard;

describe('舞台投影', () => {
  it('远边(v=0)在farY，近边(v=1)在nearY', () => {
    expect(project(0.5, 0).y).toBe(STAGE.farY);
    expect(project(0.5, 1).y).toBe(STAGE.nearY);
  });

  it('近大远小：v=1缩放1.0，v=0缩放0.72', () => {
    expect(project(0.5, 1).scale).toBe(1);
    expect(project(0.5, 0).scale).toBeCloseTo(0.72, 5);
  });

  it('梯形收缩：同一u下远边比近边更靠近中心', () => {
    const far = project(0.9, 0);
    const near = project(0.9, 1);
    expect(Math.abs(far.x - VIEW_W / 2)).toBeLessThan(Math.abs(near.x - VIEW_W / 2));
  });

  it('Boss在舞台左侧，前卫在右侧', () => {
    const s = createBattle(PARTY, BOSS);
    const b = bossPos();
    for (const u of s.units.filter(x => x.front)) {
      expect(unitPos(u).x).toBeGreaterThan(b.x);
    }
  });

  it('前卫槽2比槽0更近更大（纵深错落）', () => {
    const s = createBattle(PARTY, BOSS);
    const p0 = unitPos(unitById(s, 'swordsman')); // slot0
    const p2 = unitPos(unitById(s, 'lancer'));    // slot2
    expect(p2.y).toBeGreaterThan(p0.y);
    expect(p2.scale).toBeGreaterThan(p0.scale);
  });

  it('后备比同槽前卫更靠后（y更小）', () => {
    const s = createBattle(PARTY, BOSS);
    const front = unitPos(unitById(s, 'lancer'));
    const bench = unitPos(unitById(s, 'mage')); // slot2后备
    expect(bench.y).toBeLessThan(front.y);
  });
});