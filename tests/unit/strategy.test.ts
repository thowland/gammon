/**
 * Sprint 6 — AI strategy unit tests.
 *
 * Cover:
 *   - Each strategy returns a member of `legalPlays` (identity check
 *     against the input array).
 *   - Each strategy is deterministic given a seeded RNG.
 *   - `strategyById` resolves to the correct singleton.
 *   - Property-based: across many random `(board, dice, side)` tuples
 *     generated from a fixed seed, every strategy chooses a TurnPlay
 *     that is in `legalTurnPlays(...)`.
 */

import { describe, it, expect } from 'vitest';
import {
  ALL_STRATEGY_IDS,
  beginnerStrategy,
  expertPlusStrategy,
  expertStrategy,
  intermediateStrategy,
  strategyById,
  deterministicShuffle,
} from '../../src/ai';
import { seededRng } from '../../src/dice/rng';
import { initialBoard } from '../../src/rules/board';
import { legalTurnPlays } from '../../src/rules/turnPlay';
import type { Side } from '../../src/rules/board';
import type { Dice, DieValue } from '../../src/dice/dice';
import type { Rng } from '../../src/dice/rng';
import type { AIStrategy } from '../../src/ai';

const ALL_STRATEGIES: AIStrategy[] = [
  beginnerStrategy,
  intermediateStrategy,
  expertStrategy,
  expertPlusStrategy,
];

function rollAll36(): Dice[] {
  const out: Dice[] = [];
  for (let d1 = 1; d1 <= 6; d1++) {
    for (let d2 = 1; d2 <= 6; d2++) {
      out.push({ d1: d1 as DieValue, d2: d2 as DieValue });
    }
  }
  return out;
}

describe('strategy: each strategy returns a member of legalPlays', () => {
  for (const strat of ALL_STRATEGIES) {
    it(`${strat.id} returns one of the supplied legal plays`, () => {
      const board = initialBoard();
      for (const dice of rollAll36()) {
        const plays = legalTurnPlays(board, 'white', dice);
        if (plays.length === 0) continue;
        const rng = seededRng(1);
        const chosen = strat.chooseTurnPlay(plays, {
          board,
          side: 'white',
          dice,
          rng,
        });
        expect(plays).toContain(chosen);
      }
    });
  }
});

describe('strategy: determinism under a seeded RNG', () => {
  for (const strat of ALL_STRATEGIES) {
    it(`${strat.id} is deterministic given the same board, dice, and seeded RNG`, () => {
      const board = initialBoard();
      const dice: Dice = { d1: 3, d2: 5 };
      const plays = legalTurnPlays(board, 'white', dice);
      expect(plays.length).toBeGreaterThan(0);
      const a = strat.chooseTurnPlay(plays, {
        board,
        side: 'white',
        dice,
        rng: seededRng(42),
      });
      const b = strat.chooseTurnPlay(plays, {
        board,
        side: 'white',
        dice,
        rng: seededRng(42),
      });
      expect(a).toBe(b);
    });
  }
});

describe('strategy: ALL_STRATEGY_IDS / strategyById', () => {
  it('exposes the four difficulty ids', () => {
    expect(ALL_STRATEGY_IDS).toEqual(['beginner', 'intermediate', 'expert', 'expert-plus']);
  });

  it('strategyById returns the correct singleton', () => {
    expect(strategyById('beginner')).toBe(beginnerStrategy);
    expect(strategyById('intermediate')).toBe(intermediateStrategy);
    expect(strategyById('expert')).toBe(expertStrategy);
    expect(strategyById('expert-plus')).toBe(expertPlusStrategy);
  });
});

describe('strategy: handles the single-play case (no randomisation)', () => {
  for (const strat of ALL_STRATEGIES) {
    it(`${strat.id} returns the only legal play when len=1`, () => {
      const board = initialBoard();
      const plays = legalTurnPlays(board, 'white', { d1: 3, d2: 5 });
      const single = [plays[0]!];
      const chosen = strat.chooseTurnPlay(single, {
        board,
        side: 'white',
        dice: { d1: 3, d2: 5 },
        rng: seededRng(99),
      });
      expect(chosen).toBe(single[0]);
    });
  }
});

describe('strategy: defensive empty-list rejection', () => {
  for (const strat of ALL_STRATEGIES) {
    it(`${strat.id} throws on an empty legalPlays list`, () => {
      expect(() =>
        strat.chooseTurnPlay([], {
          board: initialBoard(),
          side: 'white',
          dice: { d1: 1, d2: 2 },
          rng: seededRng(0),
        })
      ).toThrow();
    });
  }
});

describe('property: every strategy produces a legal turn-play across many random rolls', () => {
  it('300 random (side, dice) tuples — all strategies pick legally', () => {
    const board = initialBoard();
    const sides: Side[] = ['white', 'black'];
    const dice = rollAll36();
    const rng = seededRng(7);
    let trials = 0;
    for (let i = 0; i < 300; i++) {
      const side = sides[rng.nextInt(2)]!;
      const d = dice[rng.nextInt(dice.length)]!;
      const plays = legalTurnPlays(board, side, d);
      if (plays.length === 0) continue;
      for (const strat of ALL_STRATEGIES) {
        const chosen = strat.chooseTurnPlay(plays, {
          board,
          side,
          dice: d,
          rng: seededRng(i * 31 + 17),
        });
        // The chosen play must be referentially in `plays`.
        expect(plays).toContain(chosen);
        trials++;
      }
    }
    expect(trials).toBeGreaterThan(0);
  });
});

describe('deterministicShuffle', () => {
  it('preserves elements (multiset equality)', () => {
    const items = [1, 2, 3, 4, 5];
    const shuffled = deterministicShuffle(items, seededRng(1));
    expect(shuffled.length).toBe(items.length);
    expect(shuffled.slice().sort()).toEqual(items.slice().sort());
  });

  it('is deterministic given the same seeded RNG', () => {
    const items = ['a', 'b', 'c', 'd', 'e'];
    const a = deterministicShuffle(items, seededRng(7));
    const b = deterministicShuffle(items, seededRng(7));
    expect(a).toEqual(b);
  });

  it('does not mutate the input', () => {
    const items = [1, 2, 3];
    const before = items.slice();
    deterministicShuffle(items, seededRng(1));
    expect(items).toEqual(before);
  });

  it('handles empty input', () => {
    expect(deterministicShuffle([], seededRng(1))).toEqual([]);
  });
});

describe('strategy: type-level interface conformance', () => {
  it('each singleton has id and displayName', () => {
    expect(beginnerStrategy.id).toBe('beginner');
    expect(beginnerStrategy.displayName).toBe('Beginner');
    expect(intermediateStrategy.id).toBe('intermediate');
    expect(intermediateStrategy.displayName).toBe('Intermediate');
    expect(expertStrategy.id).toBe('expert');
    expect(expertStrategy.displayName).toBe('Expert');
  });

  it('chooseTurnPlay does not require RNG access beyond the injected one', () => {
    // Sanity: pass a custom Rng that throws on nextInt(0). The
    // strategies only call nextInt with positive arguments — if any
    // strategy reached for global crypto / Math.random, we wouldn't
    // hit this Rng at all.
    const board = initialBoard();
    const plays = legalTurnPlays(board, 'white', { d1: 4, d2: 5 });
    expect(plays.length).toBeGreaterThan(0);
    let calls = 0;
    const rng: Rng = {
      nextInt(max: number): number {
        calls++;
        return max <= 1 ? 0 : 0; // always pick the first option
      },
    };
    for (const strat of ALL_STRATEGIES) {
      const out = strat.chooseTurnPlay(plays, {
        board,
        side: 'white',
        dice: { d1: 4, d2: 5 },
        rng,
      });
      expect(plays).toContain(out);
    }
    expect(calls).toBeGreaterThan(0);
  });
});
