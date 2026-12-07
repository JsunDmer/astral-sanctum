/**
 * 全自动爬塔平衡模拟：npm run sim [轮数]
 * 连跨轮次模拟：英雄升级成长会写入伪存档，晚轮次战力更高。
 * 用于调难度曲线（config/tower.ts）、敌种数值（config/enemies.ts）与成长节奏（src/meta/level.ts）。
 */
import { newRun, battleOf, settleBattle, currentRewards, advanceFloor, chooseNode, skipReward } from '../src/run/run';
import { stepBattle, autoPlayerAction } from '../src/battle/engine';
import { TOWER_TOTAL } from '../config/tower';
import { PARTY } from '../config/battle';
import { defaultSave, partyFromOrder, starBonusMods, finishRun } from '../src/meta/save';
import { doTransfer } from '../src/meta/transfer';
import { TRANSFER_LEVEL } from '../src/meta/level';
import { transfersOf } from '../config/transfers';

const N = Number(process.argv[2] ?? 300);
const save = defaultSave(); // 伪存档：只用到 levels（星级保持1★）
let wins = 0, totalFloor = 0, totalBattleTicks = 0, totalBattles = 0;
const floorHist = new Array(TOWER_TOTAL + 1).fill(0);
const reach = new Array(TOWER_TOTAL + 1).fill(0);   // 进入第n层的次数
const floorWin = new Array(TOWER_TOTAL + 1).fill(0); // 第n层获胜次数
const floorTicks = new Array(TOWER_TOTAL + 1).fill(0);
const WINDOWS: [number, number][] = [[0, 10], [10, 30], [30, 100], [100, Infinity]];
const wWins = WINDOWS.map(() => 0);
const wRuns = WINDOWS.map(() => 0);
const lvSnapshots: string[] = [];
const avgLevel = () => Object.keys(PARTY)
  .map(id => save.levels[id]?.lv ?? 1)
  .reduce((a, b) => a + b, 0) / Object.keys(PARTY).length;
const t0 = performance.now();

for (let i = 0; i < N; i++) {
  const run = newRun({
    party: partyFromOrder(save.partyOrder, save.levels, save.classes),
    extraMods: starBonusMods(save),
  });
  let guard = 0;
  while (run.phase !== 'won' && run.phase !== 'lost' && guard++ < 200) {
    if (run.phase === 'map') {
      // 基线走最硬的纯战斗路线（休整/宝箱只会让玩家更强）
      chooseNode(run, run.nodes.includes('fight') ? 'fight' : 'boss');
    } else if (run.phase === 'battle') {
      const s = battleOf(run);
      reach[run.floor]++;
      let g = 0;
      while (s.result === 'ongoing' && g++ < 20000) {
        stepBattle(s);
        if (s.activeUnitId) autoPlayerAction(s, s.activeUnitId);
      }
      totalBattleTicks += s.tick;
      totalBattles++;
      floorTicks[run.floor] += s.tick;
      if (s.result === 'win') floorWin[run.floor]++;
      settleBattle(run, s);
    } else {
      const choices = currentRewards(run);
      if (choices.length === 0) skipReward(run);
      else advanceFloor(run, choices[Math.floor(Math.random() * choices.length)].id);
    }
  }
  const won = run.phase === 'won';
  if (won) wins++;
  WINDOWS.forEach(([lo, hi], wi) => {
    if (i >= lo && i < hi) { wRuns[wi]++; if (won) wWins[wi]++; }
  });
  totalFloor += run.floor;
  floorHist[run.floor]++;
  finishRun(save, run); // 发经验 → 下一轮更强
  // 达Lv20自动转职（交替选择两条分支）
  save.partyOrder.forEach((id, hi) => {
    if (!save.classes[id] && (save.levels[id]?.lv ?? 1) >= TRANSFER_LEVEL) {
      const opts = transfersOf(id);
      const branch = opts[hi % opts.length];
      if (branch) doTransfer(save, id, branch.id);
    }
  });
  if (i === 9 || i === 29 || i === 99) lvSnapshots.push(`第${i + 1}轮后 Lv${avgLevel().toFixed(1)}`);
}

const avgLv = avgLevel();
const maxLv = Math.max(1, ...Object.values(save.levels).map(s => s.lv));

const perFloor = Array.from({ length: TOWER_TOTAL }, (_, i) => {
  const f = i + 1;
  const rate = reach[f] ? (floorWin[f] / reach[f] * 100).toFixed(0) : '-';
  const ticks = reach[f] ? (floorTicks[f] / reach[f]).toFixed(0) : '-';
  return `${f}层 ${rate}%/${ticks}t`;
}).join(' | ');
console.log('分层胜率/平均时长:', perFloor);

const winRate = (wi: number) => (wRuns[wi] ? (wWins[wi] / wRuns[wi] * 100).toFixed(0) : '-');
console.log(`对局 ${N} 轮 · 胜率 ${(wins / N * 100).toFixed(1)}% · 平均到达第 ${(totalFloor / N).toFixed(2)} 层 · 平均战斗时长 ${(totalBattleTicks / Math.max(1, totalBattles)).toFixed(0)} tick`);
console.log(`阶段胜率: 1-10轮 ${winRate(0)}% · 11-30轮 ${winRate(1)}% · 31-100轮 ${winRate(2)}% · 100+轮 ${winRate(3)}%`);
const transferred = Object.keys(save.classes).length;
console.log(`成长节奏: ${lvSnapshots.join(' · ')} · 终局平均 ${avgLv.toFixed(1)}（最高 Lv${maxLv}）· 已转职 ${transferred}/6`);
console.log('终局层数分布:', floorHist.map((c, f) => (f > 0 ? `${f}层:${c}` : '')).filter(Boolean).join('  '));
console.log(`耗时 ${(performance.now() - t0).toFixed(0)}ms`);
