/**
 * 全自动爬塔平衡模拟：npm run sim [轮数]
 * 自动AI（连携优先+最高倍率兜底）与随机遗物选择，输出胜率/到达层数/战斗时长。
 * 用于调难度曲线（config/tower.ts）与敌种数值（config/enemies.ts）。
 */
import { newRun, battleOf, settleBattle, currentRewards, advanceFloor, chooseNode } from '../src/run/run';
import { stepBattle, autoPlayerAction } from '../src/battle/engine';
import { TOWER_TOTAL } from '../config/tower';

const N = Number(process.argv[2] ?? 300);
let wins = 0, totalFloor = 0, totalBattleTicks = 0, totalBattles = 0;
const floorHist = new Array(TOWER_TOTAL + 1).fill(0);
const reach = new Array(TOWER_TOTAL + 1).fill(0);   // 进入第n层的次数
const floorWin = new Array(TOWER_TOTAL + 1).fill(0); // 第n层获胜次数
const floorTicks = new Array(TOWER_TOTAL + 1).fill(0);
const t0 = performance.now();

for (let i = 0; i < N; i++) {
  const run = newRun();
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
      advanceFloor(run, choices[Math.floor(Math.random() * choices.length)].id);
    }
  }
  if (run.phase === 'won') wins++;
  totalFloor += run.floor;
  floorHist[run.floor]++;
}

const perFloor = Array.from({ length: TOWER_TOTAL }, (_, i) => {
  const f = i + 1;
  const rate = reach[f] ? (floorWin[f] / reach[f] * 100).toFixed(0) : '-';
  const ticks = reach[f] ? (floorTicks[f] / reach[f]).toFixed(0) : '-';
  return `${f}层 ${rate}%/${ticks}t`;
}).join(' | ');
console.log('分层胜率/平均时长:', perFloor);

console.log(`对局 ${N} 轮 · 胜率 ${(wins / N * 100).toFixed(1)}% · 平均到达第 ${(totalFloor / N).toFixed(2)} 层 · 平均战斗时长 ${(totalBattleTicks / Math.max(1, totalBattles)).toFixed(0)} tick`);
console.log('终局层数分布:', floorHist.map((c, f) => (f > 0 ? `${f}层:${c}` : '')).filter(Boolean).join('  '));
console.log(`耗时 ${(performance.now() - t0).toFixed(0)}ms`);
