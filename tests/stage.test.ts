import { describe, it, expect } from 'vitest';
import { project, projectPoint, unitPos, bossPos, unitWorld, STAGE, CAMERA, VIEW_W, VIEW_H, CHAR_H } from '../src/ui/stage';
import { createBattle, unitById } from '../src/battle/state';
import { PARTY } from '../config/battle';
import { ENEMIES } from '../config/enemies';

const BOSS = ENEMIES.ironGuard;

describe('舞台投影（透视相机）', () => {
  it('远边(v=0)在farZ、近边(v=1)在nearZ所在的世界平面上', () => {
    const far = project(0.5, 0);
    const near = project(0.5, 1);
    // 近边一定画在远边下方
    expect(near.y).toBeGreaterThan(far.y);
  });

  it('近大远小：同一立绘高度在近处的像素高更大', () => {
    const far = project(0.5, 0);
    const near = project(0.5, 1);
    expect(near.scale).toBeGreaterThan(far.scale);
    // 且缩放随纵深单调递增
    let prev = 0;
    for (let v = 0; v <= 1.0001; v += 0.1) {
      const s = project(0.5, v).scale;
      expect(s).toBeGreaterThanOrEqual(prev);
      prev = s;
    }
  });

  it('透视收缩：台面近边在屏幕上比远边宽', () => {
    const farW = project(1, 0).x - project(0, 0).x;
    const nearW = project(1, 1).x - project(0, 1).x;
    expect(nearW).toBeGreaterThan(farW);
  });

  it('投影与 three 透视相机一致：视场角决定台面近边处的像素比例', () => {
    const tanHalf = Math.tan((CAMERA.fov * Math.PI) / 360);
    // 画面高度的一半对应 depth * tanHalf 的世界高度
    const d = Math.hypot(CAMERA.look.x - CAMERA.pos.x, CAMERA.look.y - CAMERA.pos.y, CAMERA.look.z - CAMERA.pos.z);
    const s = projectPoint(CAMERA.look).scale;
    expect(s).toBeCloseTo((VIEW_H / 2) / (tanHalf * d), 6);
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
    expect(unitWorld(unitById(s, 'mage')).z).toBeLessThan(unitWorld(unitById(s, 'lancer')).z);
  });

  it('站位都落在画面内，且立绘高度在可读范围内', () => {
    const s = createBattle(PARTY, BOSS);
    const points = [bossPos(), ...s.units.map(unitPos)];
    for (const p of points) {
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(VIEW_W);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(VIEW_H);
    }
    // 像素立绘不能小到看不清，也不能大到顶出画面
    const h = CHAR_H * project(0.86, 0.8).scale;
    expect(h).toBeGreaterThan(60);
    expect(h).toBeLessThan(160);
  });

  it('中轴对称：u 与 1-u 的投影关于画面中线对称', () => {
    expect(project(0.2, 0.5).x + project(0.8, 0.5).x).toBeCloseTo(VIEW_W, 6);
  });

  it('台面范围常量自洽', () => {
    expect(STAGE.nearZ).toBeGreaterThan(STAGE.farZ);
    expect(STAGE.halfW).toBeGreaterThan(0);
  });
});
