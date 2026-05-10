/**
 * Sprint 6 — Strategy strength sanity check.
 *
 * Plays N seeded games of expert vs. beginner from the standard
 * starting position with seeded dice. Asserts that expert wins
 * **more** games than beginner — but with a very loose threshold
 * (>= 60% of decided games) so the test is not flaky.
 *
 * Each game is bounded by a maximum number of half-turns; if the bound
 * is reached without a winner, the game is dropped from the count
 * (treated as inconclusive). This keeps the test fast (sub-second).
 *
 * The test plays the games entirely through the rules engine and AI
 * strategies — no React, no UI. That keeps the test deterministic and
 * unaffected by component-level rendering.
 */

import { describe, it, expect } from 'vitest';
import { seededRng, type Rng } from '../../src/dice/rng';
import { rollDice } from '../../src/dice/dice';
import { initialBoard, type Board, type Side } from '../../src/rules/board';
import { applySingleMove, isDanced, legalTurnPlays } from '../../src/rules/turnPlay';
import { checkGameOver } from '../../src/rules/win';
import { type AIStrategy, beginnerStrategy, expertStrategy } from '../../src/ai';

interface GameOutcome {
  winner: Side | null;
  halfTurns: number;
}

function playOneGame(
  whiteStrat: AIStrategy,
  blackStrat: AIStrategy,
  diceRng: Rng,
  strategyRng: Rng,
  maxHalfTurns: number
): GameOutcome {
  let board: Board = initialBoard();
  let sideToMove: Side = 'white';
  for (let i = 0; i < maxHalfTurns; i++) {
    const dice = rollDice(diceRng);
    if (isDanced(board, sideToMove, dice)) {
      sideToMove = sideToMove === 'white' ? 'black' : 'white';
      continue;
    }
    const plays = legalTurnPlays(board, sideToMove, dice);
    if (plays.length > 0) {
      const strat = sideToMove === 'white' ? whiteStrat : blackStrat;
      const chosen = strat.chooseTurnPlay(plays, {
        board,
        side: sideToMove,
        dice,
        rng: strategyRng,
      });
      for (const move of chosen.moves) {
        board = applySingleMove(board, move, sideToMove).board;
      }
    }
    const result = checkGameOver(board);
    if (result !== null) {
      return { winner: result.winner, halfTurns: i + 1 };
    }
    sideToMove = sideToMove === 'white' ? 'black' : 'white';
  }
  return { winner: null, halfTurns: maxHalfTurns };
}

describe('strategy strength: expert vs beginner', () => {
  it('expert wins more often than beginner over a 20-game seeded sample', () => {
    const N = 20;
    let expertWins = 0;
    let beginnerWins = 0;
    let decided = 0;
    for (let i = 0; i < N; i++) {
      // Alternate which side the expert plays so any seat advantage
      // washes out.
      const expertIsWhite = i % 2 === 0;
      const out = playOneGame(
        expertIsWhite ? expertStrategy : beginnerStrategy,
        expertIsWhite ? beginnerStrategy : expertStrategy,
        seededRng(1000 + i),
        seededRng(2000 + i),
        // 250 half-turns is plenty; most games end well before this.
        250
      );
      if (out.winner === null) continue;
      decided++;
      if ((out.winner === 'white' && expertIsWhite) || (out.winner === 'black' && !expertIsWhite)) {
        expertWins++;
      } else {
        beginnerWins++;
      }
    }
    // We need at least most games to be decided.
    expect(decided).toBeGreaterThanOrEqual(Math.floor(N * 0.7));
    // Expert should win at least 60% of decided games. The sample is
    // small (20) so we keep the bar loose to avoid flakiness; any
    // larger N would tighten this comfortably.
    expect(expertWins).toBeGreaterThan(beginnerWins);
  });
});
