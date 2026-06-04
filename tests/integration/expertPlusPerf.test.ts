/**
 * Sprint 12 — Expert+ performance gate.
 *
 * Five representative seeded positions × 10 trials each. Asserts
 * median ≤ TIME_BUDGET_MS and p95 ≤ TIME_BUDGET_P95_MS, both imported
 * from `expertPlusConfig`. Always logs the measurements via
 * `console.info` so tuning sees the headroom.
 *
 * Wall-clock asserts gate behind `process.env.PERF_GATE === '1'` when
 * the host environment is noisy — but the numbers are always logged.
 */

import { describe, it, expect } from 'vitest';
import { seededRng, type Rng } from '../../src/dice/rng';
import { rollDice } from '../../src/dice/dice';
import { initialBoard, type Board, type Side } from '../../src/rules/board';
import { applySingleMove, isDanced, legalTurnPlays } from '../../src/rules/turnPlay';
import { expertPlusStrategy } from '../../src/ai';
import { TIME_BUDGET_MS, TIME_BUDGET_P95_MS } from '../../src/ai/expertPlusConfig';

const TRIALS_PER_POSITION = 10;

interface PositionSeed {
  name: string;
  diceSeed: number;
  preTurns: number; // number of half-turns to advance before measuring
}

const POSITIONS: ReadonlyArray<PositionSeed> = [
  { name: 'opening', diceSeed: 901, preTurns: 0 },
  { name: 'early-contact', diceSeed: 902, preTurns: 4 },
  { name: 'mid-contact', diceSeed: 903, preTurns: 10 },
  { name: 'late-contact', diceSeed: 904, preTurns: 18 },
  { name: 'race', diceSeed: 905, preTurns: 30 },
];

function advance(
  startBoard: Board,
  startSide: Side,
  diceRng: Rng,
  halfTurns: number
): { board: Board; side: Side } {
  let board = startBoard;
  let side = startSide;
  for (let i = 0; i < halfTurns; i++) {
    const d = rollDice(diceRng);
    if (isDanced(board, side, d)) {
      side = side === 'white' ? 'black' : 'white';
      continue;
    }
    const plays = legalTurnPlays(board, side, d);
    if (plays.length === 0) {
      side = side === 'white' ? 'black' : 'white';
      continue;
    }
    // Use expert+ to advance, so we end up in realistic mid-game positions.
    const chosen = expertPlusStrategy.chooseTurnPlay(plays, {
      board,
      side,
      dice: d,
      rng: seededRng(0),
    });
    for (const m of chosen.moves) {
      board = applySingleMove(board, m, side).board;
    }
    side = side === 'white' ? 'black' : 'white';
  }
  return { board, side };
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return Number.NaN;
  const idx = Math.min(sorted.length - 1, Math.floor(q * sorted.length));
  return sorted[idx]!;
}

describe('Expert+ performance benchmark', () => {
  for (const pos of POSITIONS) {
    it(`${pos.name} position: median <= TIME_BUDGET_MS, p95 <= TIME_BUDGET_P95_MS`, () => {
      const setupRng = seededRng(pos.diceSeed);
      const { board, side } = advance(initialBoard(), 'white', setupRng, pos.preTurns);

      // Sample a dice roll that yields a non-empty legal-play set so the
      // benchmark actually exercises the search.
      const measureRng = seededRng(pos.diceSeed + 1);
      let dice = rollDice(measureRng);
      let plays = legalTurnPlays(board, side, dice);
      let tries = 0;
      while ((isDanced(board, side, dice) || plays.length === 0) && tries < 20) {
        dice = rollDice(measureRng);
        plays = legalTurnPlays(board, side, dice);
        tries++;
      }
      if (plays.length === 0) {
        // Give up — the position is a dance. Log and skip.

        console.info(`[perf] ${pos.name}: no legal plays found (dance); skipping`);
        return;
      }

      const times: number[] = [];
      for (let t = 0; t < TRIALS_PER_POSITION; t++) {
        const start = performance.now();
        expertPlusStrategy.chooseTurnPlay(plays, {
          board,
          side,
          dice,
          rng: seededRng(0),
        });
        times.push(performance.now() - start);
      }
      times.sort((a, b) => a - b);
      const median = quantile(times, 0.5);
      const p95 = quantile(times, 0.95);
      const max = times[times.length - 1]!;

      console.info(
        `[perf] ${pos.name} (n=${plays.length} candidates, ${TRIALS_PER_POSITION} trials): median ${median.toFixed(1)}ms, p95 ${p95.toFixed(1)}ms, max ${max.toFixed(1)}ms`
      );

      if (process.env.PERF_GATE === '1') {
        expect(median).toBeLessThanOrEqual(TIME_BUDGET_MS);
        expect(p95).toBeLessThanOrEqual(TIME_BUDGET_P95_MS);
      }
    }, 120_000);
  }
});
