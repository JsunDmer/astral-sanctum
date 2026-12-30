/**
 * 圣殿奇遇事件库（风险与收益并存的 Roguelike 文本抉择节点）。
 * 每个事件提供 2~3 个不同取舍方向（换血夺遗物 / 花金币重铸 / 稳健补给），纯数据驱动。
 */

export interface EventOption {
  id: string;
  label: string;
  hint: string;
  costGold?: number;
  hpDeltaPct?: number;      // 正数=全队按最大HP回复，负数=全队按当前HP献祭（保底留1HP）
  gainGold?: number;
  gainRelic?: boolean;
  gainItems?: string[];
  gainXp?: number;
}

export interface SanctumEventDef {
  id: string;
  title: string;
  subtitle: string;
  desc: string;
  options: EventOption[];
}

export const SANCTUM_EVENTS: SanctumEventDef[] = [
  {
    id: 'blood_altar',
    title: '血月祭坛',
    subtitle: 'SANCTUM ALTAR · 鲜血与星辉的交易',
    desc: '断柱环绕的黑曜石祭坛上燃着暗红幽火，铭文低语着：“以生者的体温，换取星穹遗落的器物。”',
    options: [
      { id: 'sacrifice', label: '献祭鲜血祈求遗物', hint: '全队损失 20% 当前HP → 获得 1 件随机遗物 + 45G', hpDeltaPct: -0.2, gainRelic: true, gainGold: 45 },
      { id: 'pray', label: '向星穹轻声祷告', hint: '无风险 · 全队回复 22% HP', hpDeltaPct: 0.22 },
      { id: 'loot', label: '收走祭坛旁的古币', hint: '安全获利 · 获得 40G', gainGold: 40 },
    ],
  },
  {
    id: 'lost_smith',
    title: '失落的圣殿铁匠',
    subtitle: 'FORGOTTEN FORGE · 炉火仍未熄灭',
    desc: '白发矮人铁匠靠在冷寂的星铁砧旁擦拭锤头：“还能挥剑的冒险者不多了，带够金币我就给你开一炉好货。”',
    options: [
      { id: 'forge', label: '重金委托锻造遗物', hint: '消耗 40G → 获得 1 件随机遗物', costGold: 40, gainRelic: true },
      { id: 'sharpen', label: '请他帮忙打磨兵刃', hint: '免费 · 获得「磨刀石」×1 + 20G', gainItems: ['whetstone'], gainGold: 20 },
      { id: 'rest_fire', label: '借炉火烤暖休整', hint: '免费 · 全队回复 20% HP', hpDeltaPct: 0.2 },
    ],
  },
  {
    id: 'astral_seer',
    title: '星穹占卜师',
    subtitle: 'ORACLE OF STARS · 窥见命运一角',
    desc: '披着星图斗篷的盲眼占卜师展开三枚青铜星盘：“塔顶之影正在苏醒，你想换取力量，还是保命的药瓶？”',
    options: [
      { id: 'divine', label: '支付诊金祈求星盘赐福', hint: '消耗 30G → 获得 1 件随机遗物 + 全队回复 12% HP', costGold: 30, gainRelic: true, hpDeltaPct: 0.12 },
      { id: 'elixirs', label: '索取行军秘药补给', hint: '免费 · 获得「治疗药水」×1 +「复活熏香」×1', gainItems: ['potion', 'incense'] },
    ],
  },
  {
    id: 'sealed_coffin',
    title: '封印的圣遗棺椁',
    subtitle: 'SEALED RELIQUARY · 危险的古物',
    desc: '回廊尽头停放着一具刻满雷纹的青铜棺椁，缝隙间逸散出古老的魔法威压，强行撬开势必触发护棺禁制。',
    options: [
      { id: 'pry', label: '硬扛禁制撬开棺椁', hint: '全队损失 15% 当前HP → 获得 1 件随机遗物 +「治疗药水」×1', hpDeltaPct: -0.15, gainRelic: true, gainItems: ['potion'] },
      { id: 'scavenge', label: '只搜刮外围散落金器', hint: '安全 · 获得 50G', gainGold: 50 },
    ],
  },
  {
    id: 'wandering_alchemist',
    title: '流浪炼金术士',
    subtitle: 'ALCHEMIST CAMP · 瓶罐叮当作响',
    desc: '戴着鸟嘴面具的炼金术士晃着冒紫烟的烧瓶：“我这批军需补给半价清仓，或者免费请你试喝最新疗伤药？”',
    options: [
      { id: 'bundle', label: '打包买下整箱军需', hint: '消耗 35G → 药水 + 熏香 + 磨刀石各 ×1', costGold: 35, gainItems: ['potion', 'incense', 'whetstone'] },
      { id: 'drink', label: '痛饮实验型疗伤药剂', hint: '免费 · 全队回复 35% HP', hpDeltaPct: 0.35 },
    ],
  },
  {
    id: 'ancient_statue',
    title: '残破的古神雕像',
    subtitle: 'SHATTERED IDOL · 余晖犹存',
    desc: '半截圣骑士雕像单膝跪在月光与暮霭交界处，剑柄上的凹槽仿佛仍在等待后世旅人的供奉或静思。',
    options: [
      { id: 'offer', label: '投入金币唤醒圣像赐福', hint: '消耗 45G → 获得 1 件随机遗物', costGold: 45, gainRelic: true },
      { id: 'meditate', label: '在剑影下冥想悟道', hint: '免费 · 全队回复 28% HP + 额外 35 经验', hpDeltaPct: 0.28, gainXp: 35 },
    ],
  },
];

export function eventById(id: string): SanctumEventDef | undefined {
  return SANCTUM_EVENTS.find(e => e.id === id);
}

export function rollEvent(rng: () => number = Math.random): SanctumEventDef {
  return SANCTUM_EVENTS[Math.floor(rng() * SANCTUM_EVENTS.length)];
}
