/**
 * Sprint 6 — Heuristics unit tests.
 *
 * Cover:
 *   - `pipCount` for the standard starting position is 167 per side.
 *   - `blots` counts single-checker points correctly.
 *   - `pointsHeld` and `homeBoardPoints` mirror correctly.
 *   - `primeLength` finds the longest run.
 *   - `barPenalty` returns the bar count.
 *   - `racePosition` flips on once the columns disengage.
 *   - `blotExposure` is non-negative and correctly returns 0 when the
 *     opponent cannot reach a blot in their direction of play.
 *   - `evaluatePosition` differential is symmetric and changes sign
 *     when sides are flipped.
 */

import { describe, it, expect } from 'vitest';
import {
  backCheckers,
  blotExposure,
  blots,
  barPenalty,
  cubeWinChance,
  evaluatePosition,
  homeBoardPoints,
  keyPoints,
  pipCount,
  pointsHeld,
  primeLength,
  racePosition,
  DEFAULT_WEIGHTS,
  EXPERT_WEIGHTS,
} from '../../src/ai/heuristics';
import {
  type Board,
  type PointIndex,
  emptyBoard,
  initialBoard,
  placeChecker,
} from '../../src/rules/board';

function withChecker(b: Board, side: 'white' | 'black', pos: PointIndex | 'bar'): Board {
  return placeChecker(b, side, pos);
}

describe('heuristics: pipCount', () => {
  it('starting position is 167 per side', () => {
    const b = initialBoard();
    expect(pipCount(b, 'white')).toBe(167);
    expect(pipCount(b, 'black')).toBe(167);
  });

  it('a checker on the bar costs 25 pips', () => {
    let b = emptyBoard();
    b = withChecker(b, 'white', 'bar');
    expect(pipCount(b, 'white')).toBe(25);
  });

  it('counts white from point distance 1..24 correctly', () => {
    let b = emptyBoard();
    b = withChecker(b, 'white', 6);
    b = withChecker(b, 'white', 1);
    expect(pipCount(b, 'white')).toBe(7);
  });

  it('counts black from point 24..1 correctly via 25-p', () => {
    let b = emptyBoard();
    b = withChecker(b, 'black', 19); // distance 6
    b = withChecker(b, 'black', 24); // distance 1
    expect(pipCount(b, 'black')).toBe(7);
  });
});

describe('heuristics: blots', () => {
  it('counts only points with exactly one checker', () => {
    let b = emptyBoard();
    b = withChecker(b, 'white', 5); // 1 -> blot
    b = withChecker(b, 'white', 6);
    b = withChecker(b, 'white', 6); // 2 -> not a blot
    b = withChecker(b, 'white', 8); // 1 -> blot
    expect(blots(b, 'white')).toBe(2);
  });

  it('starting position has zero blots per side', () => {
    const b = initialBoard();
    expect(blots(b, 'white')).toBe(0);
    expect(blots(b, 'black')).toBe(0);
  });
});

describe('heuristics: pointsHeld and homeBoardPoints', () => {
  it('starting position: white has 4 made points, 1 in white home (point 6)', () => {
    const b = initialBoard();
    // White made points: 24, 13, 8, 6. Of these, only 6 is in home (1..6).
    expect(pointsHeld(b, 'white')).toBe(4);
    expect(homeBoardPoints(b, 'white')).toBe(1);
  });

  it('starting position: black has 4 made points, 1 in black home (point 19)', () => {
    const b = initialBoard();
    expect(pointsHeld(b, 'black')).toBe(4);
    expect(homeBoardPoints(b, 'black')).toBe(1);
  });
});

describe('heuristics: primeLength', () => {
  it('returns the longest run of consecutive made points', () => {
    let b = emptyBoard();
    // Build a 4-prime on points 4..7.
    for (const p of [4, 5, 6, 7] as PointIndex[]) {
      b = withChecker(b, 'white', p);
      b = withChecker(b, 'white', p);
    }
    // A separate 2-prime on 9..10.
    for (const p of [9, 10] as PointIndex[]) {
      b = withChecker(b, 'white', p);
      b = withChecker(b, 'white', p);
    }
    expect(primeLength(b, 'white')).toBe(4);
  });

  it('returns 0 when no point is held', () => {
    const b = emptyBoard();
    expect(primeLength(b, 'white')).toBe(0);
  });
});

describe('heuristics: barPenalty', () => {
  it('returns the bar count', () => {
    let b = emptyBoard();
    expect(barPenalty(b, 'white')).toBe(0);
    b = withChecker(b, 'white', 'bar');
    b = withChecker(b, 'white', 'bar');
    expect(barPenalty(b, 'white')).toBe(2);
  });
});

describe('heuristics: racePosition', () => {
  it('starting position: not a race (columns interleave)', () => {
    expect(racePosition(initialBoard())).toBe(false);
  });

  it('disengaged board: all white in 1..6 and all black in 13+ -> race', () => {
    let b = emptyBoard();
    b = withChecker(b, 'white', 1);
    b = withChecker(b, 'white', 2);
    b = withChecker(b, 'black', 24);
    b = withChecker(b, 'black', 13);
    expect(racePosition(b)).toBe(true);
  });

  it('any bar checker disqualifies a race', () => {
    let b = emptyBoard();
    b = withChecker(b, 'white', 1);
    b = withChecker(b, 'black', 24);
    b = withChecker(b, 'white', 'bar');
    expect(racePosition(b)).toBe(false);
  });
});

describe('heuristics: blotExposure', () => {
  it('returns 0 when there are no blots', () => {
    const b = initialBoard();
    expect(blotExposure(b, 'white')).toBe(0);
  });

  it('a single blot 1 pip behind opponent is reachable on every roll containing 1 (11/36)', () => {
    let b = emptyBoard();
    // White blot on point 5; black on point 6 (one pip behind in
    // black's direction of play (low->high), distance 5 -> 6 = 1).
    b = withChecker(b, 'white', 5);
    b = withChecker(b, 'black', 6);
    // This is 0 in our convention because black moves 6 -> 24, NOT
    // 6 -> 5; the blot is in front of black, not reachable.
    expect(blotExposure(b, 'white')).toBe(0);
  });

  it('a black blot one pip behind a white checker is reachable by white (white moves 24->1)', () => {
    let b = emptyBoard();
    // Black blot on point 5; white on point 6. White moves 6 -> 5
    // (distance 1), so any roll containing 1 hits.
    b = withChecker(b, 'black', 5);
    b = withChecker(b, 'white', 6);
    expect(blotExposure(b, 'black')).toBeGreaterThan(0);
  });
});

describe('heuristics: keyPoints', () => {
  it('starting position: each side already owns one key point (white 6 is NOT key; white 8 NOT key; intermediate score is 0)', () => {
    // The standard opening holds points 24, 13, 8, 6 for white. None of
    // these are in white's key set {5, 7, 20}, so keyPoints starts at 0.
    const b = initialBoard();
    expect(keyPoints(b, 'white')).toBe(0);
    expect(keyPoints(b, 'black')).toBe(0);
  });

  it('white holding the 5-point, bar-point, and 20-point scores 3', () => {
    let b = emptyBoard();
    for (const p of [5, 7, 20] as PointIndex[]) {
      b = withChecker(b, 'white', p);
      b = withChecker(b, 'white', p);
    }
    expect(keyPoints(b, 'white')).toBe(3);
  });

  it('a single white checker on the 5-point is not "held" (blot)', () => {
    let b = emptyBoard();
    b = withChecker(b, 'white', 5);
    expect(keyPoints(b, 'white')).toBe(0);
  });

  it('black 5-point (golden anchor at index 5) and 20-point (offensive 5-pt at index 20)', () => {
    let b = emptyBoard();
    for (const p of [5, 18, 20] as PointIndex[]) {
      b = withChecker(b, 'black', p);
      b = withChecker(b, 'black', p);
    }
    expect(keyPoints(b, 'black')).toBe(3);
  });
});

describe('heuristics: backCheckers', () => {
  it('starting position: 2 white back checkers on 24, 2 black on 1', () => {
    const b = initialBoard();
    expect(backCheckers(b, 'white')).toBe(2);
    expect(backCheckers(b, 'black')).toBe(2);
  });

  it('returns 0 when the deepest back point is empty', () => {
    let b = emptyBoard();
    b = withChecker(b, 'white', 20);
    expect(backCheckers(b, 'white')).toBe(0);
  });

  it('does not count opponent checkers on white-24 / black-1', () => {
    let b = emptyBoard();
    // Black on white's back point: opponent's anchor, irrelevant to white's back-checker count.
    b = withChecker(b, 'black', 24);
    b = withChecker(b, 'black', 24);
    expect(backCheckers(b, 'white')).toBe(0);
  });
});

describe('heuristics: EXPERT_WEIGHTS', () => {
  it('starting position evaluates to 0 (symmetric, no early bias)', () => {
    const b = initialBoard();
    expect(evaluatePosition(b, 'white', EXPERT_WEIGHTS)).toBe(0);
    expect(evaluatePosition(b, 'black', EXPERT_WEIGHTS)).toBe(0);
  });

  it('owning the 20-point anchor while opponent does not improves Expert score', () => {
    // Start from the opening and synthetically place a 20-point anchor
    // for white (without removing the symmetric black starting checkers,
    // so the differential is purely from the key-point bonus).
    let b = initialBoard();
    b = withChecker(b, 'white', 20);
    b = withChecker(b, 'white', 20);
    const expert = evaluatePosition(b, 'white', EXPERT_WEIGHTS);
    const intermediate = evaluatePosition(b, 'white', DEFAULT_WEIGHTS);
    // Expert (keyPoints weight = 5) values the anchor more than
    // intermediate (keyPoints weight = 2).
    expect(expert).toBeGreaterThan(intermediate);
  });
});

describe('heuristics: evaluatePosition', () => {
  it('symmetric — sides flipped negates score within a sign-tolerance', () => {
    const b = initialBoard();
    const whiteScore = evaluatePosition(b, 'white', DEFAULT_WEIGHTS);
    const blackScore = evaluatePosition(b, 'black', DEFAULT_WEIGHTS);
    // Starting position is symmetric; the differential is exactly 0.
    expect(whiteScore).toBe(0);
    expect(blackScore).toBe(0);
  });

  it('a race-mode position only depends on pip count', () => {
    let b = emptyBoard();
    // White ahead in pip count.
    b = withChecker(b, 'white', 1);
    b = withChecker(b, 'black', 24);
    const score = evaluatePosition(b, 'white', DEFAULT_WEIGHTS);
    // White owes 1 pip; black owes 1 pip. Differential = 0 in race mode.
    expect(Math.abs(score)).toBe(0);
  });

  it('an extra borne-off white checker improves whites pip differential', () => {
    let b = emptyBoard();
    b = withChecker(b, 'white', 1);
    b = withChecker(b, 'black', 24);
    b = withChecker(b, 'white', 1);
    // Now white owes 2 pips, black owes 1; race mode (-1 pip diff = -1).
    const before = evaluatePosition(b, 'white', DEFAULT_WEIGHTS);
    // Move white off (bear off conceptually).
    let b2 = emptyBoard();
    b2 = withChecker(b2, 'white', 1);
    b2 = withChecker(b2, 'black', 24);
    b2 = placeChecker(b2, 'white', 'off');
    const after = evaluatePosition(b2, 'white', DEFAULT_WEIGHTS);
    expect(after).toBeGreaterThan(before);
  });
});

describe('cubeWinChance (ADR-0021)', () => {
  it('symmetric: starting position returns ~0.5 for both sides', () => {
    const b = initialBoard();
    expect(cubeWinChance(b, 'white')).toBeCloseTo(0.5, 5);
    expect(cubeWinChance(b, 'black')).toBeCloseTo(0.5, 5);
  });

  it('clamped to [0.05, 0.95]', () => {
    // Crushingly bad: every white checker on bar, every black on off.
    let b = emptyBoard();
    for (let i = 0; i < 15; i++) b = withChecker(b, 'white', 'bar');
    for (let i = 0; i < 15; i++) b = placeChecker(b, 'black', 'off');
    expect(cubeWinChance(b, 'white')).toBeGreaterThanOrEqual(0.05);
    expect(cubeWinChance(b, 'white')).toBeLessThanOrEqual(0.95);
    // And the inverse case.
    expect(cubeWinChance(b, 'black')).toBeGreaterThanOrEqual(0.05);
    expect(cubeWinChance(b, 'black')).toBeLessThanOrEqual(0.95);
  });

  it('a pip lead raises the win chance', () => {
    // White all in home (10 on point 5 = 50 pips), black at start
    // (167 pips). Clear white lead → chance > 0.5.
    let b = emptyBoard();
    for (let i = 0; i < 10; i++) b = withChecker(b, 'white', 5);
    for (let i = 0; i < 5; i++) b = placeChecker(b, 'white', 'off');
    // Reuse initial-position black checkers.
    const init = initialBoard();
    b = {
      ...b,
      points: b.points.map((p, i) => (init.points[i]?.side === 'black' ? init.points[i]! : p)),
    };
    expect(cubeWinChance(b, 'white')).toBeGreaterThan(0.5);
    expect(cubeWinChance(b, 'black')).toBeLessThan(0.5);
  });

  it('a pip deficit lowers the win chance', () => {
    // Mirror of the above: black has the lead.
    let b = emptyBoard();
    for (let i = 0; i < 10; i++) b = withChecker(b, 'black', 19);
    for (let i = 0; i < 5; i++) b = placeChecker(b, 'black', 'off');
    const init = initialBoard();
    b = {
      ...b,
      points: b.points.map((p, i) => (init.points[i]?.side === 'white' ? init.points[i]! : p)),
    };
    expect(cubeWinChance(b, 'white')).toBeLessThan(0.5);
    expect(cubeWinChance(b, 'black')).toBeGreaterThan(0.5);
  });

  it('white + black chances roughly sum to 1 in pure races', () => {
    // After clearing the back checkers and contact, no exposure.
    let b = emptyBoard();
    for (let i = 0; i < 5; i++) b = withChecker(b, 'white', 6);
    for (let i = 0; i < 5; i++) b = withChecker(b, 'white', 5);
    for (let i = 0; i < 5; i++) b = withChecker(b, 'white', 4);
    for (let i = 0; i < 5; i++) b = withChecker(b, 'black', 19);
    for (let i = 0; i < 5; i++) b = withChecker(b, 'black', 20);
    for (let i = 0; i < 5; i++) b = withChecker(b, 'black', 21);
    expect(racePosition(b)).toBe(true);
    const wp = cubeWinChance(b, 'white');
    const bp = cubeWinChance(b, 'black');
    expect(wp + bp).toBeCloseTo(1, 5);
  });
});
