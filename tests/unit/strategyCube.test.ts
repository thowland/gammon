/**
 * AI cube-decision unit tests (ADR-0021).
 *
 * Cover, for each strategy:
 *   - `shouldOfferDouble` and `shouldAcceptDouble` at representative
 *     positions across the win-chance scale.
 *   - Beginner: never offers; takes liberally.
 *   - Intermediate: 60%-75% offer window, 25% take-point.
 *   - Expert: 55%-78% offer window, 22% take-point.
 *   - Crawford / cube-ownership / cube-at-64 gating via `canOfferDouble`.
 *
 * Positions are race-only boards constructed by stacking N checkers on
 * a single point per side, with the remainder borne off. That lets us
 * land at exact pip counts (and therefore exact `cubeWinChance` values).
 */

import { describe, it, expect } from 'vitest';
import {
  type AICubeContext,
  type AIStrategy,
  beginnerStrategy,
  expertStrategy,
  intermediateStrategy,
} from '../../src/ai';
import { cubeWinChance } from '../../src/ai/heuristics';
import { type MatchState, newMatch } from '../../src/rules/match';
import {
  type Board,
  type PointIndex,
  type Side,
  emptyBoard,
  placeChecker,
} from '../../src/rules/board';
import { seededRng } from '../../src/dice/rng';

/**
 * Build a pure-race board with `whiteCount` white checkers on
 * `whitePoint` (rest borne off) and `blackCount` black on `blackPoint`
 * (rest borne off). Pip counts are exact: `whiteCount * whitePoint` for
 * white and `blackCount * (25 - blackPoint)` for black.
 *
 * Caller must ensure `whitePoint < blackPoint` so racePosition is true.
 */
function exactRace(
  whitePoint: PointIndex,
  whiteCount: number,
  blackPoint: PointIndex,
  blackCount: number
): Board {
  let b = emptyBoard();
  for (let i = 0; i < whiteCount; i++) b = placeChecker(b, 'white', whitePoint);
  for (let i = 0; i < 15 - whiteCount; i++) b = placeChecker(b, 'white', 'off');
  for (let i = 0; i < blackCount; i++) b = placeChecker(b, 'black', blackPoint);
  for (let i = 0; i < 15 - blackCount; i++) b = placeChecker(b, 'black', 'off');
  return b;
}

function ctx(board: Board, side: Side, match: MatchState = newMatch(7)): AICubeContext {
  return { board, side, match, rng: seededRng(0) };
}

// Sanity-check the helper before relying on it.
describe('exactRace helper', () => {
  it('produces a true race position with target pip counts', () => {
    // 10 white on 5, 10 black on 19 → white 50, black 60.
    const b = exactRace(5, 10, 19, 10);
    expect(cubeWinChance(b, 'white')).toBeCloseTo(1 / (1 + Math.exp(-10 / 15)), 3);
  });
});

describe('Beginner cube decisions', () => {
  const s: AIStrategy = beginnerStrategy;

  it('never offers a double, regardless of position', () => {
    // Crushing white lead.
    expect(s.shouldOfferDouble(ctx(exactRace(1, 5, 24, 15), 'white'))).toBe(false);
    // Balanced.
    expect(s.shouldOfferDouble(ctx(exactRace(6, 10, 19, 10), 'white'))).toBe(false);
    // Crushing white loss.
    expect(s.shouldOfferDouble(ctx(exactRace(6, 15, 24, 5), 'white'))).toBe(false);
  });

  it('accepts equal positions (~50% chance)', () => {
    expect(s.shouldAcceptDouble(ctx(exactRace(6, 10, 19, 10), 'white'))).toBe(true);
  });

  it('accepts modestly losing positions (~30% chance)', () => {
    // White pips 72 (12 × 6), black pips 60 (10 × 6). Diff -12, chance ~0.31.
    const b = exactRace(6, 12, 19, 10);
    expect(cubeWinChance(b, 'white')).toBeGreaterThan(0.18);
    expect(s.shouldAcceptDouble(ctx(b, 'white'))).toBe(true);
  });

  it('drops crushingly bad positions (< 18% chance)', () => {
    // White pips 90 (15 × 6), black pips 30 (5 × 6). Diff -60, chance ~0.02.
    const b = exactRace(6, 15, 19, 5);
    expect(cubeWinChance(b, 'white')).toBeLessThan(0.18);
    expect(s.shouldAcceptDouble(ctx(b, 'white'))).toBe(false);
  });
});

describe('Intermediate cube decisions', () => {
  const s: AIStrategy = intermediateStrategy;

  it('does not offer from a balanced race (50%)', () => {
    expect(s.shouldOfferDouble(ctx(exactRace(6, 10, 19, 10), 'white'))).toBe(false);
  });

  it('offers in the comfortable lead window (~67%)', () => {
    // White pips 50 (10 × 5), black 60 (10 × 6). Diff +10, chance ~0.66.
    const b = exactRace(5, 10, 19, 10);
    const p = cubeWinChance(b, 'white');
    expect(p).toBeGreaterThanOrEqual(0.6);
    expect(p).toBeLessThanOrEqual(0.75);
    expect(s.shouldOfferDouble(ctx(b, 'white'))).toBe(true);
  });

  it('does not offer when "too good to double" (> 75%)', () => {
    // White pips 25 (5 × 5), black 55 (5 × 11). Diff +30, chance ~0.88.
    const b = exactRace(5, 5, 14, 5);
    expect(cubeWinChance(b, 'white')).toBeGreaterThan(0.75);
    expect(s.shouldOfferDouble(ctx(b, 'white'))).toBe(false);
  });

  it('takes just above the 25% threshold', () => {
    // White 72 (12 × 6), black 54 (9 × 6). Diff -18, chance ~0.23.
    // Intermediate take-point is 0.25 — this position should DROP for
    // intermediate but TAKE for expert (its take-point is 0.22).
    const b = exactRace(6, 12, 19, 9);
    expect(cubeWinChance(b, 'white')).toBeLessThan(0.25);
    expect(cubeWinChance(b, 'white')).toBeGreaterThan(0.22);
    expect(s.shouldAcceptDouble(ctx(b, 'white'))).toBe(false);
  });

  it('takes a position above 25%', () => {
    // White 60 (10 × 6), black 54 (9 × 6). Diff -6, chance ~0.40.
    const b = exactRace(6, 10, 19, 9);
    expect(cubeWinChance(b, 'white')).toBeGreaterThan(0.25);
    expect(s.shouldAcceptDouble(ctx(b, 'white'))).toBe(true);
  });

  it('drops far below 25%', () => {
    // White 90 (15 × 6), black 30 (5 × 6). Diff -60.
    const b = exactRace(6, 15, 19, 5);
    expect(s.shouldAcceptDouble(ctx(b, 'white'))).toBe(false);
  });

  it('respects canOfferDouble: never offers during Crawford', () => {
    const b = exactRace(5, 10, 19, 10); // would otherwise offer
    const m: MatchState = { ...newMatch(7), isCrawfordGame: true };
    expect(s.shouldOfferDouble({ board: b, side: 'white', match: m, rng: seededRng(0) })).toBe(
      false
    );
  });

  it('respects canOfferDouble: never offers when opponent owns the cube', () => {
    const b = exactRace(5, 10, 19, 10);
    const m: MatchState = { ...newMatch(7), cubeValue: 2, cubeOwner: 'black' };
    expect(s.shouldOfferDouble({ board: b, side: 'white', match: m, rng: seededRng(0) })).toBe(
      false
    );
  });

  it('respects canOfferDouble: never offers when cube is at 64', () => {
    const b = exactRace(5, 10, 19, 10);
    const m: MatchState = { ...newMatch(7), cubeValue: 64, cubeOwner: 'white' };
    expect(s.shouldOfferDouble({ board: b, side: 'white', match: m, rng: seededRng(0) })).toBe(
      false
    );
  });
});

describe('Expert cube decisions', () => {
  const s: AIStrategy = expertStrategy;

  it('offers slightly earlier than intermediate (55%-78% window)', () => {
    // ~58%: white pips 60 (10 × 6), black 66 (11 × 6). Diff +6.
    // logistic(6/15) ≈ 0.598. Above expert's 55, below intermediate's 60.
    const b = exactRace(6, 10, 19, 11);
    const p = cubeWinChance(b, 'white');
    expect(p).toBeGreaterThanOrEqual(0.55);
    expect(p).toBeLessThan(0.6);
    expect(s.shouldOfferDouble(ctx(b, 'white'))).toBe(true);
    expect(intermediateStrategy.shouldOfferDouble(ctx(b, 'white'))).toBe(false);
  });

  it('takes positions intermediate would drop (22%-25% range)', () => {
    // Same setup as the intermediate "just above 22%" case.
    const b = exactRace(6, 12, 19, 9);
    const p = cubeWinChance(b, 'white');
    expect(p).toBeGreaterThanOrEqual(0.22);
    expect(p).toBeLessThan(0.25);
    expect(s.shouldAcceptDouble(ctx(b, 'white'))).toBe(true);
    expect(intermediateStrategy.shouldAcceptDouble(ctx(b, 'white'))).toBe(false);
  });

  it('drops below the 22% threshold', () => {
    // White 90 (15 × 6), black 30 (5 × 6). Diff -60, chance ~0.02.
    const b = exactRace(6, 15, 19, 5);
    expect(s.shouldAcceptDouble(ctx(b, 'white'))).toBe(false);
  });

  it('does not offer "too good" positions (> 78%)', () => {
    // ~88% lead.
    const b = exactRace(5, 5, 14, 5);
    expect(s.shouldOfferDouble(ctx(b, 'white'))).toBe(false);
  });
});
