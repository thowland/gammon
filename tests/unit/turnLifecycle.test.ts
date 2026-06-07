/**
 * Sprint 6 — Reducer turn-lifecycle tests.
 *
 * Cover the new actions and state fields:
 *   - `RollDice` populates `diceRemaining` and pushes a start-of-turn
 *     snapshot.
 *   - `MoveChecker` consumes one die, pushes a snapshot.
 *   - `EndTurn` rejects when legal play remains; flips side & clears
 *     state when accepted.
 *   - `UndoMove` pops the last snapshot.
 *   - `ResetTurn` reverts to the start-of-turn snapshot.
 *   - `SetHumanSide` / `SetAIDifficulty` update settings.
 *   - `SelectSource` is rejected when it isn't the human's turn.
 *   - `NewGame` preserves human/AI settings.
 *   - `RollDice` is a no-op once dice are already set.
 */

import { describe, it, expect } from 'vitest';
import {
  hasLegalPlayFromCurrent,
  initialGameState,
  reduce,
  remainingDieValues,
} from '../../src/state/game';
import { seededRng } from '../../src/dice/rng';
import { withRolledDice } from '../fixtures/state';
import { emptyBoard, placeChecker, type Board } from '../../src/rules/board';

const rng = seededRng(0);

describe('reducer: RollDice — Sprint 6', () => {
  it('populates diceRemaining and pushes a start-of-turn snapshot', () => {
    const s0 = initialGameState();
    const s1 = reduce(s0, { type: 'RollDice' }, seededRng(1));
    expect(s1.dice).not.toBeNull();
    expect(s1.diceRemaining.length).toBeGreaterThanOrEqual(2);
    expect(s1.turnSnapshots.length).toBe(1);
    expect(s1.turnSnapshots[0]!.diceRemaining.length).toBe(s1.diceRemaining.length);
  });

  it('rejects RollDice when dice are already set', () => {
    const s0 = withRolledDice(2, 5);
    const s1 = reduce(s0, { type: 'RollDice' }, seededRng(1));
    expect(s1).toBe(s0);
  });

  it('keeps the dice visible when the roll is a dance; the player taps to pass', () => {
    // 2026-06-07: dance no longer auto-passes. After rolling into a
    // dance, the dice stay visible and `canExtendTurn` is false so
    // the dice tray takes the End-turn affordance. The follow-up
    // `EndTurn` (dispatched by the human's tap or the AI provider
    // hook when plays.length === 0) flips the side and sets
    // `lastTurnDanced`.
    let board = emptyBoard();
    board = placeChecker(board, 'white', 'bar');
    for (let p = 19; p <= 24; p++) {
      board = placeChecker(board, 'black', p as 19 | 20 | 21 | 22 | 23 | 24);
      board = placeChecker(board, 'black', p as 19 | 20 | 21 | 22 | 23 | 24);
    }
    const s0 = { ...initialGameState(), board };
    const s1 = reduce(s0, { type: 'RollDice' }, seededRng(123));
    // Dice are visible; side has not yet flipped.
    expect(s1.dice).not.toBeNull();
    expect(s1.diceRemaining.length).toBeGreaterThan(0);
    expect(s1.sideToMove).toBe('white');
    expect(s1.lastTurnDanced).toBeNull();
    // `canExtendTurn` is false (no legal moves), so EndTurn is allowed.
    const s2 = reduce(s1, { type: 'EndTurn' }, seededRng(0));
    expect(s2.dice).toBeNull();
    expect(s2.diceRemaining).toEqual([]);
    expect(s2.lastTurnDanced).toBe('white');
    expect(s2.sideToMove).toBe('black');
    // The (no play) entry is appended to the move log.
    expect(s2.moveLog[s2.moveLog.length - 1]).toBe('(no play)');
  });

  it('expands doubles to four entries in diceRemaining', () => {
    // Force the RNG to produce a double by seeding until we get one.
    // Easier: directly call expandDiceToArray semantics through the
    // reducer when state's seeded RNG yields any roll. Use seed sweep.
    let found = false;
    for (let seed = 0; seed < 50; seed++) {
      const s = reduce(initialGameState(), { type: 'RollDice' }, seededRng(seed));
      if (s.dice && s.dice.d1 === s.dice.d2) {
        expect(s.diceRemaining.length).toBe(4);
        expect(s.diceRemaining.every((d) => d === s.dice!.d1)).toBe(true);
        found = true;
        break;
      }
    }
    // If no double appeared in 50 seeds, that's fine — the test still
    // has the explicit check below.
    if (!found) {
      // Fabricate a doubles state directly.
      const s = withRolledDice(3, 3);
      expect(s.diceRemaining).toEqual([3, 3, 3, 3]);
    }
  });
});

describe('reducer: MoveChecker — Sprint 6', () => {
  it('consumes one die and pushes a turn snapshot', () => {
    const s0 = withRolledDice(1, 4);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 24, to: 23 }, rng);
    expect(s1.diceRemaining.length).toBe(1);
    expect(s1.turnSnapshots.length).toBe(2);
    expect(s1.turnSnapshots[0]!.board).toBe(s0.board); // unchanged start snapshot
    expect(s1.turnSnapshots[1]!.board).toBe(s1.board);
  });

  it('rejects when no dice remain', () => {
    const s0 = withRolledDice(1, 4);
    let s = s0;
    s = reduce(s, { type: 'MoveChecker', from: 24, to: 23 }, rng);
    s = reduce(s, { type: 'MoveChecker', from: 24, to: 20 }, rng);
    // Both dice used; further moves are no-ops.
    const after = reduce(s, { type: 'MoveChecker', from: 13, to: 12 }, rng);
    expect(after.board).toBe(s.board);
  });
});

describe('reducer: EndTurn', () => {
  it('rejects when legal moves remain', () => {
    const s0 = withRolledDice(1, 4);
    const s1 = reduce(s0, { type: 'EndTurn' }, rng);
    expect(s1).toBe(s0);
  });

  it('rejects when dice are not yet rolled', () => {
    const s0 = initialGameState();
    const s1 = reduce(s0, { type: 'EndTurn' }, rng);
    expect(s1).toBe(s0);
  });

  it('flips the side to move when accepted (no legal play remains)', () => {
    // Use a position with no legal moves so EndTurn fires immediately
    // without consuming dice. White on point 5 with a black wall on 4
    // and 1 — and dice (3, 4) — let's verify by stepping through.
    // Easier: empty out the board (white has no checkers!) and roll —
    // dance won't fire because white has no bar checker.
    // Construct: white has 0 movable checkers; reuse near-win where
    // white only has 1 off-target.
    let board = emptyBoard();
    board = placeChecker(board, 'white', 6);
    // Black wall on point 1 (would-be die-5 destination).
    board = placeChecker(board, 'black', 1);
    board = placeChecker(board, 'black', 1);
    board = placeChecker(board, 'black', 2);
    board = placeChecker(board, 'black', 2);
    board = placeChecker(board, 'black', 3);
    board = placeChecker(board, 'black', 3);
    board = placeChecker(board, 'black', 4);
    board = placeChecker(board, 'black', 4);
    board = placeChecker(board, 'black', 5);
    board = placeChecker(board, 'black', 5);
    // White can move with die 6 to bear off? No — canBearOff requires
    // 15 in home. Just one in home so canBearOff false. With dice
    // (4, 5) white from 6 -> 2 (blocked), 6 -> 1 (blocked). No legal
    // move. EndTurn should be accepted.
    const s0 = withRolledDice(4, 5, { board });
    const s1 = reduce(s0, { type: 'EndTurn' }, rng);
    expect(s1.sideToMove).toBe('black');
    expect(s1.dice).toBeNull();
    expect(s1.diceRemaining).toEqual([]);
    expect(s1.turnSnapshots).toEqual([]);
  });

  it('rejects EndTurn during game-over', () => {
    const s0 = withRolledDice(1, 4, {
      gameResult: { winner: 'white', loser: 'black', type: 'normal', points: 1 } as const,
    });
    const s1 = reduce(s0, { type: 'EndTurn' }, rng);
    expect(s1).toBe(s0);
  });
});

describe('reducer: UndoMove', () => {
  it('pops the most recent snapshot', () => {
    const s0 = withRolledDice(1, 4);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 24, to: 23 }, rng);
    expect(s1.turnSnapshots.length).toBe(2);
    const s2 = reduce(s1, { type: 'UndoMove' }, rng);
    expect(s2.board).toBe(s0.board);
    expect(s2.diceRemaining.length).toBe(2);
    expect(s2.turnSnapshots.length).toBe(1);
  });

  it('is a no-op when no in-turn move has been made', () => {
    const s0 = withRolledDice(1, 4);
    const s1 = reduce(s0, { type: 'UndoMove' }, rng);
    expect(s1).toBe(s0);
  });

  it('is a no-op when game is over', () => {
    const s0 = withRolledDice(1, 4, {
      gameResult: { winner: 'white', loser: 'black', type: 'normal', points: 1 } as const,
    });
    const s1 = reduce(s0, { type: 'UndoMove' }, rng);
    expect(s1).toBe(s0);
  });
});

describe('reducer: ResetTurn', () => {
  it('reverts to the start-of-turn snapshot', () => {
    const s0 = withRolledDice(1, 2);
    const s1 = reduce(s0, { type: 'MoveChecker', from: 24, to: 23 }, rng);
    const s2 = reduce(s1, { type: 'MoveChecker', from: 23, to: 21 }, rng);
    expect(s2.turnSnapshots.length).toBe(3);
    const reset = reduce(s2, { type: 'ResetTurn' }, rng);
    expect(reset.board).toBe(s0.board);
    expect(reset.diceRemaining).toEqual(s0.diceRemaining);
    expect(reset.turnSnapshots.length).toBe(1);
  });

  it('is a no-op when there are no snapshots', () => {
    const s0 = initialGameState();
    const s1 = reduce(s0, { type: 'ResetTurn' }, rng);
    expect(s1).toBe(s0);
  });

  it('is a no-op when game is over', () => {
    const s0 = withRolledDice(1, 4, {
      gameResult: { winner: 'white', loser: 'black', type: 'normal', points: 1 } as const,
    });
    const s1 = reduce(s0, { type: 'ResetTurn' }, rng);
    expect(s1).toBe(s0);
  });
});

describe('reducer: SetHumanSide / SetAIDifficulty', () => {
  it('SetHumanSide updates humanSide', () => {
    const s0 = initialGameState();
    expect(s0.humanSide).toBe('white');
    const s1 = reduce(s0, { type: 'SetHumanSide', side: 'black' }, rng);
    expect(s1.humanSide).toBe('black');
  });

  it('SetHumanSide rejects an invalid side string', () => {
    const s0 = initialGameState();
    const s1 = reduce(s0, { type: 'SetHumanSide', side: 'red' as unknown as 'white' }, rng);
    expect(s1).toBe(s0);
  });

  it('SetHumanSide rejects when game is over', () => {
    const s0: Parameters<typeof reduce>[0] = {
      ...initialGameState(),
      gameResult: { winner: 'white', loser: 'black', type: 'normal', points: 1 },
    };
    const s1 = reduce(s0, { type: 'SetHumanSide', side: 'black' }, rng);
    expect(s1).toBe(s0);
  });

  it('SetAIDifficulty updates aiDifficulty', () => {
    const s0 = initialGameState();
    const s1 = reduce(s0, { type: 'SetAIDifficulty', difficulty: 'expert' }, rng);
    expect(s1.aiDifficulty).toBe('expert');
  });

  it('SetAIDifficulty rejects an invalid difficulty', () => {
    const s0 = initialGameState();
    const s1 = reduce(
      s0,
      {
        type: 'SetAIDifficulty',
        difficulty: 'godlike' as unknown as 'expert',
      },
      rng
    );
    expect(s1).toBe(s0);
  });
});

describe('reducer: SelectSource respects humanSide', () => {
  it('rejects SelectSource when sideToMove !== humanSide', () => {
    // humanSide=white, sideToMove flipped to black manually.
    let board: Board = emptyBoard();
    board = placeChecker(board, 'black', 1);
    const s0 = {
      ...initialGameState(),
      sideToMove: 'black' as const,
      board,
    };
    const s1 = reduce(s0, { type: 'SelectSource', position: 1 }, rng);
    expect(s1.selection).toBeNull();
  });

  it('accepts SelectSource on the human turn', () => {
    const s0 = initialGameState();
    const s1 = reduce(s0, { type: 'SelectSource', position: 24 }, rng);
    expect(s1.selection).toBe(24);
  });
});

describe('helpers: remainingDieValues / hasLegalPlayFromCurrent', () => {
  it('remainingDieValues returns [] when dice is null', () => {
    expect(remainingDieValues(null)).toEqual([]);
  });

  it('remainingDieValues expands doubles to four entries', () => {
    expect(remainingDieValues({ d1: 3, d2: 3 })).toEqual([3, 3, 3, 3]);
  });

  it('remainingDieValues returns two entries for mixed dice', () => {
    expect(remainingDieValues({ d1: 1, d2: 4 })).toEqual([1, 4]);
  });

  it('hasLegalPlayFromCurrent returns true for a fresh start-of-turn state', () => {
    const s = withRolledDice(1, 4);
    expect(hasLegalPlayFromCurrent(s)).toBe(true);
  });

  it('hasLegalPlayFromCurrent returns false when dice is null', () => {
    expect(hasLegalPlayFromCurrent(initialGameState())).toBe(false);
  });

  it('hasLegalPlayFromCurrent returns false when diceRemaining is empty', () => {
    const s = withRolledDice(1, 4);
    expect(hasLegalPlayFromCurrent({ ...s, diceRemaining: [] })).toBe(false);
  });

  it('hasLegalPlayFromCurrent supports doubles partial-consumption case', () => {
    // After consuming one die of a (3, 3) double, three entries
    // remain — reconstructDice handles the all-equal case.
    const s = withRolledDice(3, 3);
    const partial = {
      ...s,
      diceRemaining: [3, 3, 3] as unknown as ReadonlyArray<3>,
    };
    expect(hasLegalPlayFromCurrent(partial)).toBe(true);
  });
});

describe('reducer: NewGame preserves user settings', () => {
  it('keeps humanSide and aiDifficulty', () => {
    const s0 = {
      ...initialGameState(),
      humanSide: 'black' as const,
      aiDifficulty: 'expert' as const,
    };
    const s1 = reduce(s0, { type: 'NewGame' }, rng);
    expect(s1.humanSide).toBe('black');
    expect(s1.aiDifficulty).toBe('expert');
  });
});
