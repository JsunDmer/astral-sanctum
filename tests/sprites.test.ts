import { describe, it, expect } from 'vitest';
import { frameAt, CHAR_ANIMS, BOSS_ANIMS } from '../src/ui/sprites';

describe('精灵动画帧计算', () => {
  it('循环动画按fps取模：idle 6fps 4帧，1秒后回到第0帧', () => {
    const idle = CHAR_ANIMS.idle;
    expect(frameAt(idle, 0)).toBe(0);
    expect(frameAt(idle, 0.5)).toBe(3); // 0.5*6=3
    expect(frameAt(idle, 1)).toBe(2);   // 6%4=2
  });

  it('非循环动画停在最后一帧：attack 4帧，超时后未3', () => {
    const atk = CHAR_ANIMS.attack;
    expect(frameAt(atk, 0)).toBe(0);
    expect(frameAt(atk, 10)).toBe(3);
  });

  it('Boss死亡动画5帧不循环', () => {
    expect(frameAt(BOSS_ANIMS.death, 100)).toBe(4);
  });

  it('角色attack在第11行、Boss attack在第2行（与素材json一致）', () => {
    expect(CHAR_ANIMS.attack.row).toBe(11);
    expect(BOSS_ANIMS.attack.row).toBe(2);
  });
});