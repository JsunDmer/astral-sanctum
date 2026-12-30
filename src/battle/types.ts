/**
 * 战斗系统的领域类型。
 * 纯数据+纯函数模块，不依赖DOM，便于vitest单测（渲染层在src/ui）。
 */

/** 段位标签。破防无标签：任意攻击按威力累积破防值（见combo.ts） */
export type ComboTag = 'none' | 'break' | 'topple' | 'launch' | 'smash';
export const COMBO_ORDER: ComboTag[] = ['none', 'break', 'topple', 'launch', 'smash'];
export const COMBO_NAMES: Record<ComboTag, string> = {
  none: '无', break: '破防', topple: '倒地', launch: '挑飞', smash: '落地',
};

/** 段位技能配置：comboPower为连携强度P，与Boss韧性T比较决定是否推进 */
export interface SkillConfig {
  id: string;
  name: string;
  kind: 'phys' | 'magic' | 'buff' | 'heal';
  power: number;              // 伤害倍率（buff/heal为0）
  tag: ComboTag;
  comboPower: number;
  cdTicks: number;            // 冷却以tick计，与ATB统一时间单位
  delay: number;              // 迟滞：行动后槽值（负值=下次行动更晚）
  desc: string;
  bonusVsState?: ComboTag;    // 对处于该状态的目标伤害加成
  bonusPct?: number;
  healPct?: number;           // 回复最大HP的比例
  healAll?: boolean;
  selfBuff?: StatBuff;
  teamBuff?: StatBuff;
}

export interface StatBuff {
  atkPct?: number; defPct?: number; resPct?: number; duration: number;
}

/** 入场技：切换入场自动触发，不吃迟滞（设计文档2.3.3） */
export interface EntrySkill {
  id: string; name: string; tag: ComboTag; power: number; comboPower: number; healPct?: number;
}

export type Rarity = 'N' | 'R' | 'SR' | 'SSR';
export const RARITY_NAMES: Record<Rarity, string> = {
  N: '普通', R: '稀有', SR: '超稀有', SSR: '传说',
};
export const RARITY_COLORS: Record<Rarity, string> = {
  N: '#8a8f9c', R: '#3fd8c2', SR: '#b48aff', SSR: '#e8b34b',
};

export interface CharacterConfig {
  id: string; name: string; cls: string; color: string;
  role: string;               // 四连定位标签（图鉴/编队展示）
  lore: string;               // 一句话档案（图鉴详情）
  rarity: Rarity;             // 稀有度：决定特性档位与抽卡权重
  traits: string[];           // 特性id（config/traits.ts）
  spd: number; hp: number; atk: number; mag: number; def: number; res: number;
  slot: 0 | 1 | 2;            // 绑定槽位：前卫与后备成对
  front: boolean;             // 初始是否前卫
  basic: { power: number };
  skills: [string, string, string];
  entry: EntrySkill;
}

export interface BossSkillConfig {
  id: string; name: string; power: number;
  target: 'single' | 'all' | 'self';
  delay: number; desc: string;
  clearsBreak?: boolean;      // 回复架势：清除破防（设计文档2.2.2风险点）
  selfDefBuff?: number;
}

/** 敌种韧性剖面（设计文档2.2.4）：决定免疫段与追击倍率变体 */
export type EnemyProfile = 'normal' | 'heavy' | 'colossus' | 'flying' | 'spirit';
export const PROFILE_NAMES: Record<EnemyProfile, string> = {
  normal: '普通', heavy: '重甲型', colossus: '巨躯型', flying: '飞行型', spirit: '灵体型',
};

export interface BossConfig {
  id: string; name: string; title?: string; color: string;
  profile?: EnemyProfile;
  hue?: number;               // 立绘色相偏移（同一占位素材区分外观）
  spd: number; hp: number; atk: number; def: number; res: number;
  toughness: Record<Exclude<ComboTag, 'none'>, number>;
  comboImmune?: ComboTag[];   // 永久免疫段位：巨躯=倒地，飞行=挑飞
  magicBreakOnly?: boolean;   // 灵体特性：物理攻击不累积破防，魔法/星辉破防效率 ×2
  smashMul?: number;          // 落地追击倍率覆盖（巨躯2.0，飞行2.2）
  skills: BossSkillConfig[];
}

/** 运行中的单位状态 */
export interface Unit {
  cfg: CharacterConfig;
  hp: number; maxHp: number;
  gauge: number;              // 行动槽 0-1000（迟滞可为负）
  front: boolean;
  alive: boolean;
  cooldowns: Record<string, number>;  // skillId -> 剩余tick
  entryReadyAt: number;       // 入场技下次可用的tick
  buffs: ActiveBuff[];
}

export interface ActiveBuff { atkPct: number; defPct: number; resPct: number; until: number; source: string }

export interface BossState {
  cfg: BossConfig;
  hp: number; maxHp: number;
  gauge: number;
  spdMul: number;             // 狂暴速度倍率
  comboState: ComboTag;       // 当前连携段位
  comboUntil: number;         // 当前段位到期tick
  accum: Record<Exclude<ComboTag, 'none'>, number>; // 各段位韧性累积
  immuneUntil: number;        // 连携免疫到期tick
  exhaustUntil: number;       // 力竭到期tick
  defBuffUntil: number;       // 回复架势的防御强化到期
  nextSkillIdx: number;       // 预告的下一技能
  frozen: boolean;            // 倒地/挑飞期间行动槽冻结
  phase?: 1 | 2;              // 关底 Boss 阶段（50% HP 触发二阶段觉醒）
}

export interface LogEntry { tick: number; text: string; kind: 'player' | 'boss' | 'combo' | 'system' }

/** 遗物对战斗数值的修正（config/relics.ts 的 modsOf 累加生成；全部为加法字段） */
export interface BattleMods {
  atkPct: number;           // 全队攻击/魔力
  hpPct: number;            // 全队最大HP
  spdPct: number;           // 全队速度
  dmgTakenPct: number;      // 我方受伤减免（0~1）
  breakDefDownExtra: number;// 破防期间额外减防
  breakPowerPct: number;    // 破防值累积速度
  windowExtra: number;      // 倒地/挑飞窗口延长tick
  smashMulExtra: number;    // 落地追击倍率加成
  entryPowerPct: number;    // 入场技威力
  healOnSmashPct: number;   // 四连完成全队回复
  switchCdReduce: number;   // 切换后备槽位冷却缩减tick（切人接力流）
  burstCdReset: number;     // 星辉连携发动时行动者全部技能冷却缩减tick（星辉爆发流）
  smashKnockExtra: number;  // 四连完成额外击退Boss行动槽与延长力竭（冰霜控场流）
  comboDmgPct: number;      // Boss处于破防/倒地/挑飞期间全队伤害额外加成（连携核爆流）
  startComboPoints: number; // 开战初始自带连携点（开局起爆流）
  magicDmgPct: number;      // 魔法攻击伤害与破防加成（奥术破盾流）
}

export const NO_MODS: BattleMods = {
  atkPct: 0, hpPct: 0, spdPct: 0, dmgTakenPct: 0,
  breakDefDownExtra: 0, breakPowerPct: 0, windowExtra: 0,
  smashMulExtra: 0, entryPowerPct: 0, healOnSmashPct: 0,
  switchCdReduce: 0, burstCdReset: 0, smashKnockExtra: 0,
  comboDmgPct: 0, startComboPoints: 0, magicDmgPct: 0,
};

/** 玩家在当前行动回合可执行的指令 */
export type Action =
  | { type: 'basic' }
  | { type: 'skill'; skillId: string }
  | { type: 'switch' };

export interface BattleStats {
  maxHit: number;
  smashes: number;
  damageByHero: Record<string, number>;
}

export interface BattleState {
  tick: number;
  units: Unit[];              // 6人：按slot排列，front标记区分前后卫
  boss: BossState;
  activeUnitId: string | null; // 等待玩家指令的前卫；null=时间流动中
  slotSwitchReadyAt: [number, number, number];
  comboPoints: number;
  log: LogEntry[];
  result: 'ongoing' | 'win' | 'lose';
  mods: BattleMods;           // 遗物修正（爬塔层内生效）
  items: Record<string, number>; // 战斗道具（与RunState共享引用，使用后同步扣除）
  stats?: BattleStats;        // 本场战绩统计（供结算 MVP 复盘）
}