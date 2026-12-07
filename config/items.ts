/**
 * 战斗道具（设计文档6.3.3的最小版）：局内金币购买，战斗中消耗，不跨Run保留。
 * 效果全部落在既有战斗管道上（治疗/复活/攻击buff），不引入新机制。
 */
export interface ItemDef {
  id: string;
  name: string;
  glyph: string;   // 单字图标
  desc: string;
  cost: number;    // 金币
}

export const ITEMS: ItemDef[] = [
  { id: 'potion', name: '治疗药水', glyph: '药', desc: '回复HP比例最低前卫 35% 最大HP', cost: 25 },
  { id: 'incense', name: '复活熏香', glyph: '香', desc: '复活一名阵亡英雄（50% HP，后备待命）', cost: 55 },
  { id: 'whetstone', name: '磨刀石', glyph: '磨', desc: '当前行动者攻击 +40%，持续 20tick', cost: 30 },
];

export function itemById(id: string): ItemDef | undefined {
  return ITEMS.find(i => i.id === id);
}

/** 战斗胜利的金币收益：按节点类型 */
export const GOLD_REWARD = { fight: 10, elite: 20, boss: 30 } as const;
