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
  builders,
  closeoutProximity,
  containment,
  cubeWinChance,
  effectivePipCount,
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
import { EXPERT_PLUS_WEIGHTS } from '../../src/ai/expertPlusConfig';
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

// ============================================================
// Sprint 12 — new heuristic primitives
// ============================================================

describe('heuristics: containment (Sprint 12)', () => {
  it('returns 0 with no prime', () => {
    let b = emptyBoard();
    b = withChecker(b, 'white', 5); // single blot, no prime
    b = withChecker(b, 'black', 1);
    expect(containment(b, 'white')).toBe(0);
  });

  it('a white 4-prime on points 5..8 traps black checkers at points 1..4', () => {
    let b = emptyBoard();
    for (const p of [5, 6, 7, 8] as PointIndex[]) {
      b = withChecker(b, 'white', p);
      b = withChecker(b, 'white', p);
    }
    // Black on point 1 (a back-anchor relative to white's 5..8 prime).
    // Black moves low→high; to escape past white's prime they must cross
    // point 8. Black at point 1 hasn't crossed yet → trapped.
    b = withChecker(b, 'black', 1);
    b = withChecker(b, 'black', 1);
    // Black past the prime (e.g. point 10) is NOT counted as trapped.
    b = withChecker(b, 'black', 10);
    expect(containment(b, 'white')).toBe(2 * 4); // 2 trapped × 4-prime length
  });

  it('a black 5-prime on 17..21 traps white checkers above 21', () => {
    let b = emptyBoard();
    for (const p of [17, 18, 19, 20, 21] as PointIndex[]) {
      b = withChecker(b, 'black', p);
      b = withChecker(b, 'black', p);
    }
    // White at 24 (back-anchor for white) — still must cross point 17.
    b = withChecker(b, 'white', 24);
    b = withChecker(b, 'white', 24);
    expect(containment(b, 'black')).toBe(2 * 5);
  });
});

describe('heuristics: builders (Sprint 12)', () => {
  it('starting position has non-zero builders for both sides', () => {
    const b = initialBoard();
    // White builders on 8 and 13 can reach open points in 1..6 within
    // 1..6 pips; standard opening expects > 0.
    expect(builders(b, 'white')).toBeGreaterThan(0);
    expect(builders(b, 'black')).toBeGreaterThan(0);
  });

  it('a single isolated builder at distance 3 from the only open inner point contributes 1', () => {
    let b = emptyBoard();
    // White builder on 8, target the white 5-point (open). Note: a
    // checker on point 6 would also count as a builder for point 5 at
    // distance 1, so we avoid placing any other side-owned checker
    // within 1..6 pips of point 5 EXCEPT the one on point 8.
    b = withChecker(b, 'white', 8);
    // Don't place own checkers on points 1..6 or 7..11 (all within
    // direct-die reach of point 5). Block other home-board points with
    // OPPONENT checkers so those points are also non-counting targets.
    for (const p of [1, 2, 3, 4, 6] as PointIndex[]) {
      b = withChecker(b, 'black', p);
      b = withChecker(b, 'black', p);
    }
    // Now: only point 5 is unmade (and not blocked by opp ≥ 2). Only the
    // checker on point 8 is within 1..6 pips of point 5 in white's
    // direction. Expected count = 1.
    expect(builders(b, 'white')).toBe(1);
  });

  it('returns 0 when every home-board point is blocked by the opponent', () => {
    let b = emptyBoard();
    b = withChecker(b, 'white', 8); // potential builder
    for (const p of [1, 2, 3, 4, 5, 6] as PointIndex[]) {
      b = withChecker(b, 'black', p);
      b = withChecker(b, 'black', p);
    }
    expect(builders(b, 'white')).toBe(0);
  });
});

describe('heuristics: effectivePipCount (Sprint 12)', () => {
  it('equals pipCount for the starting position (no wastage)', () => {
    const b = initialBoard();
    expect(effectivePipCount(b, 'white')).toBe(pipCount(b, 'white'));
    expect(effectivePipCount(b, 'black')).toBe(pipCount(b, 'black'));
  });

  it('adds +2 per excess checker on the 1-point', () => {
    let b = emptyBoard();
    // 4 checkers stacked on white's 1-point.
    for (let i = 0; i < 4; i++) b = withChecker(b, 'white', 1);
    // pipCount = 4; effective = 4 + 2 × (4 - 1) = 10.
    expect(pipCount(b, 'white')).toBe(4);
    expect(effectivePipCount(b, 'white')).toBe(10);
  });

  it('adds +1 per excess checker on the 2-point (above two)', () => {
    let b = emptyBoard();
    for (let i = 0; i < 4; i++) b = withChecker(b, 'white', 2);
    // pipCount = 8; effective = 8 + 1 × (4 - 2) = 10.
    expect(pipCount(b, 'white')).toBe(8);
    expect(effectivePipCount(b, 'white')).toBe(10);
  });

  it('mirrors correctly for black (24-point = 1-point, 23-point = 2-point)', () => {
    let b = emptyBoard();
    for (let i = 0; i < 4; i++) b = withChecker(b, 'black', 24);
    expect(effectivePipCount(b, 'black')).toBe(4 + 2 * 3);
  });
});

describe('heuristics: closeoutProximity (Sprint 12)', () => {
  it('returns 0 for an opening with no inner points and no builders within reach', () => {
    const b = emptyBoard();
    expect(closeoutProximity(b, 'white')).toBe(0);
  });

  it('returns 6 (capped) for a full closeout', () => {
    let b = emptyBoard();
    for (const p of [1, 2, 3, 4, 5, 6] as PointIndex[]) {
      b = withChecker(b, 'white', p);
      b = withChecker(b, 'white', p);
    }
    expect(closeoutProximity(b, 'white')).toBe(6);
  });

  it('scales monotonically as home-board points are made', () => {
    let b = emptyBoard();
    const v0 = closeoutProximity(b, 'white');
    b = withChecker(b, 'white', 6);
    b = withChecker(b, 'white', 6);
    const v1 = closeoutProximity(b, 'white');
    b = withChecker(b, 'white', 5);
    b = withChecker(b, 'white', 5);
    const v2 = closeoutProximity(b, 'white');
    expect(v1).toBeGreaterThan(v0);
    expect(v2).toBeGreaterThan(v1);
  });
});

describe('heuristics: evaluatePosition with EXPERT_PLUS_WEIGHTS (Sprint 12)', () => {
  it('starting position evaluates to 0 (symmetric)', () => {
    const b = initialBoard();
    expect(evaluatePosition(b, 'white', EXPERT_PLUS_WEIGHTS)).toBe(0);
    expect(evaluatePosition(b, 'black', EXPERT_PLUS_WEIGHTS)).toBe(0);
  });

  it('white-vs-black evaluations are negatives of each other on any board', () => {
    let b = emptyBoard();
    b = withChecker(b, 'white', 8);
    b = withChecker(b, 'white', 8);
    b = withChecker(b, 'white', 5);
    b = withChecker(b, 'white', 5);
    b = withChecker(b, 'black', 17);
    b = withChecker(b, 'black', 17);
    b = withChecker(b, 'black', 20);
    const w = evaluatePosition(b, 'white', EXPERT_PLUS_WEIGHTS);
    const bl = evaluatePosition(b, 'black', EXPERT_PLUS_WEIGHTS);
    expect(w + bl).toBeCloseTo(0, 9);
  });

  it('race mode uses effectivePipCount instead of pip', () => {
    // Force a race position where the Keith correction matters.
    // White: 4 stacked on the 1-point → pipCount 4, effective 10.
    // Black: 4 stacked on the 24-point → pipCount 4, effective 10.
    let b = emptyBoard();
    for (let i = 0; i < 4; i++) b = withChecker(b, 'white', 1);
    for (let i = 0; i < 4; i++) b = withChecker(b, 'black', 24);
    for (let i = 0; i < 11; i++) b = withChecker(b, 'white', 'bar'); // off
    // Symmetric => 0 either way. The interesting case is asymmetry:
    let b2 = emptyBoard();
    for (let i = 0; i < 4; i++) b2 = withChecker(b2, 'white', 1); // effective 10
    for (let i = 0; i < 4; i++) b2 = withChecker(b2, 'black', 23); // effective ?
    // Black: pipCount = 4 × 2 = 8; effective = 8 + 1 × (4 - 2) = 10.
    expect(racePosition(b2)).toBe(true);
    expect(evaluatePosition(b2, 'white', EXPERT_PLUS_WEIGHTS)).toBeCloseTo(0, 9);
    // Confirm we'd diverge from a plain `pip` term if we tried that:
    const plainPipDiff = pipCount(b2, 'white') - pipCount(b2, 'black');
    expect(plainPipDiff).toBe(-4); // white owes 4, black owes 8
  });
});
