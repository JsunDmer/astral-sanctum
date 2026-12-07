/**
 * 转职操作：Lv20 起每名英雄二选一，转职后不可更改（写入存档 classes）。
 */
import { transferById } from '../../config/transfers';
import { TRANSFER_LEVEL } from './level';
import type { MetaSave } from './save';

export function doTransfer(save: MetaSave, heroId: string, transferId: string): boolean {
  if (save.classes[heroId]) return false;
  const def = transferById(transferId);
  if (!def || def.heroId !== heroId) return false;
  const lv = save.levels[heroId]?.lv ?? 1;
  if (lv < TRANSFER_LEVEL) return false;
  save.classes[heroId] = transferId;
  return true;
}
