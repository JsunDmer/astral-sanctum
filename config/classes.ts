/**
 * 职业图鉴数据（M4 最小版）：游戏内 6 个职业各一条。
 * 四连定位/战斗定位/成长星级取材于设计文档3.2/3.3职业表，龙骑为本作补充职业。
 * 转职树（基础→高级→最上级）尚未实装，此处只呈现现状。
 */
export interface ClassDef {
  id: string;              // 与 CharacterConfig.cls 一致
  name: string;
  line: string;            // 职业路线
  weapon: string;
  role: string;            // 四连定位
  combat: string;          // 战斗定位
  growth: [number, number, number, number, number, number]; // 力/魔/速/体/防/魔防（★1-5）
  desc: string;
}

export const CLASSES: ClassDef[] = [
  {
    id: '剑圣', name: '剑圣', line: '战士系', weapon: '长剑',
    role: '破防专家', combat: '物理近战爆发',
    growth: [5, 1, 3, 3, 2, 2],
    desc: '碎甲击与疾风斩快速累积破防，为全队打开连携窗口。',
  },
  {
    id: '刺客', name: '刺客', line: '盗贼系', weapon: '拳腿短刃',
    role: '倒地专家', combat: '物理敏捷输出',
    growth: [3, 1, 5, 2, 2, 2],
    desc: '以绊腿放倒敌人，再以连打收割；速度就是她的护甲。',
  },
  {
    id: '龙骑', name: '龙骑', line: '战士系·枪术', weapon: '长枪',
    role: '挑飞专家', combat: '物理突进输出',
    growth: [4, 1, 4, 3, 3, 2],
    desc: '升龙枪精准挑飞，把倒地窗口延长为全队的输出机会。',
  },
  {
    id: '骑士', name: '骑士', line: '战士系', weapon: '剑盾',
    role: '追击专家', combat: '重装坦克',
    growth: [3, 1, 2, 5, 5, 3],
    desc: '落盾击完成四连收尾，守护领域为全队撑起防线。',
  },
  {
    id: '祭司', name: '祭司', line: '僧侣系', weapon: '法杖',
    role: '追击+治疗', combat: '治疗辅助',
    growth: [1, 5, 2, 3, 2, 4],
    desc: '祝福维持全队血线，圣光亦能在空隙补上输出。',
  },
  {
    id: '元素法师', name: '元素法师', line: '法师系', weapon: '魔法',
    role: '挑飞专家', combat: '魔法 AOE 输出',
    growth: [1, 5, 2, 2, 1, 4],
    desc: '元素爆发挑起敌人，火球与炎之壁掌控战场节奏。',
  },
];

export const GROWTH_LABELS = ['力', '魔', '速', '体', '防', '魔防'] as const;
