import { describe, expect, it } from 'vitest';
import { bearOffDestinationsFrom, bearOffMoves, canBearOff } from '../../src/rules/bearOff';
import { legalMoves } from '../../src/rules/moves';
import { legalTurnPlays } from '../../src/rules/turnPlay';
import { emptyBoard, placeChecker, type PointIndex } from '../../src/rules/board';
import {
  BLACK_READY_TO_BEAR_OFF,
  STARTING_POSITION,
  WHITE_BEAR_OFF_OVERSHOOT,
  WHITE_HOME_WITH_BAR_CHECKER,
  WHITE_NEARLY_HOME,
  WHITE_NEAR_WIN,
  WHITE_READY_TO_BEAR_OFF,
} from '../fixtures/positions';

describe('rules/bearOff: canBearOff', () => {
  it('returns false at the starting position for either side', () => {
    expect(canBearOff(STARTING_POSITION(), 'white')).toBe(false);
    expect(canBearOff(STARTING_POSITION(), 'black')).toBe(false);
  });

  it('returns true when all 15 white checkers are in the home board', () => {
    expect(canBearOff(WHITE_READY_TO_BEAR_OFF(), 'white')).toBe(true);
  });

  it('returns true when all 15 black checkers are in the home board', () => {
    expect(canBearOff(BLACK_READY_TO_BEAR_OFF(), 'black')).toBe(true);
  });

  it('returns false when the side has any checker on the bar (even if all others are home)', () => {
    expect(canBearOff(WHITE_HOME_WITH_BAR_CHECKER(), 'white')).toBe(false);
  });

  it('returns false when one checker is still outside the home board', () => {
    expect(canBearOff(WHITE_NEARLY_HOME(), 'white')).toBe(false);
  });

  it('returns true when 14 borne off and the 15th is in the home board', () => {
    expect(canBearOff(WHITE_NEAR_WIN(), 'white')).toBe(true);
  });

  it('returns false when 14 borne off and the 15th is back from the home board', () => {
    // White: 14 off, one checker on point 7 (just outside home).
    let b = emptyBoard();
    b = placeChecker(b, 'white', 7);
    for (let i = 0; i < 14; i++) b = placeChecker(b, 'white', 'off');
    expect(canBearOff(b, 'white')).toBe(false);
  });

  it('asymmetric: white can be home while black cannot, and vice versa', () => {
    const b = WHITE_READY_TO_BEAR_OFF();
    expect(canBearOff(b, 'white')).toBe(true);
    // Black has 15 on point 13 — not in 19..24.
    expect(canBearOff(b, 'black')).toBe(false);
  });
});

describe('rules/bearOff: bearOffMoves — exact-match', () => {
  it('a die equal to a point distance bears off that point', () => {
    // White ready: a die of 6 should bear off from point 6 (exact).
    const moves = bearOffMoves(WHITE_READY_TO_BEAR_OFF(), 'white', [6]);
    expect(moves).toContainEqual({ from: 6, to: 'off', die: 6 });
  });

  it('die of 1 bears off from point 1', () => {
    const moves = bearOffMoves(WHITE_READY_TO_BEAR_OFF(), 'white', [1]);
    expect(moves).toContainEqual({ from: 1, to: 'off', die: 1 });
  });

  it('returns empty when canBearOff is false', () => {
    expect(bearOffMoves(STARTING_POSITION(), 'white', [3])).toEqual([]);
    expect(bearOffMoves(WHITE_NEARLY_HOME(), 'white', [3])).toEqual([]);
    expect(bearOffMoves(WHITE_HOME_WITH_BAR_CHECKER(), 'white', [3])).toEqual([]);
  });

  it('returns empty when no home-board points are occupied', () => {
    // 15 white off, none on the board. (Edge case: shouldn't happen in
    // a real game flow because we'd already have detected gameOver, but
    // the bear-off generator handles it gracefully.)
    let b = emptyBoard();
    for (let i = 0; i < 15; i++) b = placeChecker(b, 'white', 'off');
    for (let i = 0; i < 15; i++) b = placeChecker(b, 'black', 13);
    expect(bearOffMoves(b, 'white', [1, 2, 3, 4, 5, 6])).toEqual([]);
  });
});

describe('rules/bearOff: bearOffMoves — overshoot rule', () => {
  it('a die higher than the highest occupied point bears off the highest checker', () => {
    // White's only checker is on point 3. Die 5 overshoots — legal.
    const moves = bearOffMoves(WHITE_BEAR_OFF_OVERSHOOT(), 'white', [5]);
    expect(moves).toContainEqual({ from: 3, to: 'off', die: 5 });
  });

  it('die equal to the highest occupied point bears off that point (exact, not overshoot)', () => {
    const moves = bearOffMoves(WHITE_BEAR_OFF_OVERSHOOT(), 'white', [3]);
    expect(moves).toContainEqual({ from: 3, to: 'off', die: 3 });
  });

  it('a die smaller than the highest occupied home point cannot overshoot', () => {
    // White on points 5 and 1. Die 4: cannot bear off point 5 (4 < 5,
    // and 5 is the highest), cannot bear off point 1 (1 < 4, but 5 is
    // higher and a 4 would not bear off the highest). die 4 should
    // therefore produce NO bear-off moves; die 4 only moves 5 -> 1,
    // which is a within-home-board move handled by legalMoves.
    let b = emptyBoard();
    b = placeChecker(b, 'white', 5);
    b = placeChecker(b, 'white', 1);
    for (let i = 0; i < 13; i++) b = placeChecker(b, 'white', 'off');
    for (let i = 0; i < 15; i++) b = placeChecker(b, 'black', 13);
    expect(bearOffMoves(b, 'white', [4])).toEqual([]);
    // legalMoves should still expose the within-home-board move.
    expect(legalMoves(b, 'white', [4])).toContainEqual({ from: 5, to: 1, die: 4 });
  });

  it('with checkers on both 5 and 1, die 6 bears off the highest (point 5)', () => {
    let b = emptyBoard();
    b = placeChecker(b, 'white', 5);
    b = placeChecker(b, 'white', 1);
    for (let i = 0; i < 13; i++) b = placeChecker(b, 'white', 'off');
    for (let i = 0; i < 15; i++) b = placeChecker(b, 'black', 13);
    const moves = bearOffMoves(b, 'white', [6]);
    expect(moves).toContainEqual({ from: 5, to: 'off', die: 6 });
    // Critically, die 6 should NOT bear off the lower checker via overshoot:
    expect(moves).not.toContainEqual({ from: 1, to: 'off', die: 6 });
  });
});

describe('rules/bearOff: bearOffMoves — black-side symmetry', () => {
  it('die 1 bears off from point 24 (black-side exact match)', () => {
    const moves = bearOffMoves(BLACK_READY_TO_BEAR_OFF(), 'black', [1]);
    expect(moves).toContainEqual({ from: 24, to: 'off', die: 1 });
  });

  it('die 6 bears off from point 19 (black-side exact match)', () => {
    const moves = bearOffMoves(BLACK_READY_TO_BEAR_OFF(), 'black', [6]);
    expect(moves).toContainEqual({ from: 19, to: 'off', die: 6 });
  });

  it('overshoot for black: only a checker on point 22, die 6 -> bear off (4 pip overshoot)', () => {
    let b = emptyBoard();
    b = placeChecker(b, 'black', 22);
    for (let i = 0; i < 14; i++) b = placeChecker(b, 'black', 'off');
    for (let i = 0; i < 15; i++) b = placeChecker(b, 'white', 13);
    // distance from 22 to off (black) = 25 - 22 = 3. Die 6 > 3 and 22
    // is the highest occupied -> overshoot legal.
    const moves = bearOffMoves(b, 'black', [6]);
    expect(moves).toContainEqual({ from: 22, to: 'off', die: 6 });
  });
});

describe('rules/bearOff: bearOffMoves — bar disqualifies', () => {
  it('a checker on the bar means bearOffMoves returns empty even if all others are home', () => {
    expect(bearOffMoves(WHITE_HOME_WITH_BAR_CHECKER(), 'white', [1, 2, 3, 4, 5, 6])).toEqual([]);
  });
});

describe('rules/bearOff: legalMoves integration', () => {
  it('legalMoves now includes bear-off moves once canBearOff', () => {
    const b = WHITE_READY_TO_BEAR_OFF();
    const moves = legalMoves(b, 'white', [6]);
    expect(moves.some((m) => m.to === 'off')).toBe(true);
    expect(moves).toContainEqual({ from: 6, to: 'off', die: 6 });
  });

  it("doesn't add bear-off moves to legalMoves mid-game", () => {
    const moves = legalMoves(STARTING_POSITION(), 'white', [1, 4]);
    for (const m of moves) {
      expect(m.to).not.toBe('off');
    }
  });
});

describe('rules/bearOff: bearOffDestinationsFrom', () => {
  it("returns ['off'] for a home-board point with a legal bear-off", () => {
    expect(bearOffDestinationsFrom(WHITE_READY_TO_BEAR_OFF(), 'white', [6], 6)).toEqual(['off']);
  });
  it('returns [] for a home-board point without a bear-off under these dice', () => {
    // Point 6 with die 1 — within-home-board move (6 -> 5), no bear-off.
    expect(bearOffDestinationsFrom(WHITE_READY_TO_BEAR_OFF(), 'white', [1], 6)).toEqual([]);
  });
  it('returns [] for any point when canBearOff is false', () => {
    expect(bearOffDestinationsFrom(STARTING_POSITION(), 'white', [6], 6)).toEqual([]);
  });
  it('rejects a non-point-index source defensively', () => {
    expect(
      bearOffDestinationsFrom(WHITE_READY_TO_BEAR_OFF(), 'white', [6], 99 as unknown as PointIndex)
    ).toEqual([]);
  });
});

describe('rules/bearOff: turn-play interaction', () => {
  it('legalTurnPlays picks up bear-off moves for ready-to-bear-off positions', () => {
    const b = WHITE_READY_TO_BEAR_OFF();
    const plays = legalTurnPlays(b, 'white', { d1: 6, d2: 5 });
    // Some play uses both dice to bear off.
    const both = plays.filter(
      (p) => p.diceUsed.length === 2 && p.moves.every((m) => m.to === 'off')
    );
    expect(both.length).toBeGreaterThan(0);
  });

  it('max-dice rule respected through bear-off (must use both dice when possible)', () => {
    const b = WHITE_READY_TO_BEAR_OFF();
    const plays = legalTurnPlays(b, 'white', { d1: 1, d2: 2 });
    // Both dice can be used in some ordering — must use both.
    for (const p of plays) {
      expect(p.diceUsed.length).toBe(2);
    }
  });

  it('bear-off can finish out the game in legalTurnPlays (15 borne off)', () => {
    // White's last checker on point 1; die 1 bears off.
    const plays = legalTurnPlays(WHITE_NEAR_WIN(), 'white', { d1: 1, d2: 6 });
    const winning = plays.find((p) => p.resultingBoard.off.white === 15);
    expect(winning).toBeDefined();
  });
});
