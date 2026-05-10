/**
 * Unit tests for the per-checker slot identity helper introduced by
 * ADR-0015 to fix the checker-teleport bug.
 *
 * The module is pure (no React, no DOM, no localStorage) so the tests
 * exercise it through plain inputs/outputs.
 */

import { describe, expect, it } from 'vitest';
import {
  type Board,
  emptyBoard,
  initialBoard,
  placeChecker,
  removeChecker,
} from '../../src/rules/board';
import {
  CHECKERS_PER_SIDE,
  type Slot,
  buildInitialSlots,
  updateSlots,
} from '../../src/ui/checkerSlots';

function findSlot(slots: ReadonlyArray<Slot>, id: string): Slot | undefined {
  return slots.find((s) => s.id === id);
}

describe('checkerSlots — buildInitialSlots', () => {
  it('produces 30 slots for the starting board (15 per side)', () => {
    const slots = buildInitialSlots(initialBoard());
    expect(slots).toHaveLength(2 * CHECKERS_PER_SIDE);
    const whites = slots.filter((s) => s.side === 'white');
    const blacks = slots.filter((s) => s.side === 'black');
    expect(whites).toHaveLength(15);
    expect(blacks).toHaveLength(15);
  });

  it('produces stable slot ids `${side}-0`..`${side}-14`', () => {
    const slots = buildInitialSlots(initialBoard());
    for (let i = 0; i < 15; i++) {
      expect(findSlot(slots, `white-${i}`)).toBeDefined();
      expect(findSlot(slots, `black-${i}`)).toBeDefined();
    }
  });

  it('walks numbered points 1..24 in ascending order, then bar, then off', () => {
    // Walk 1, 5, bar, off; verify slot order is 1, 5, bar, off.
    let board = emptyBoard();
    board = placeChecker(board, 'white', 1);
    board = placeChecker(board, 'white', 5);
    board = placeChecker(board, 'white', 'bar');
    board = placeChecker(board, 'white', 'off');
    const slots = buildInitialSlots(board);
    const whites = slots.filter((s) => s.side === 'white');
    expect(whites[0]?.position).toBe(1);
    expect(whites[1]?.position).toBe(5);
    expect(whites[2]?.position).toBe('bar');
    expect(whites[3]?.position).toBe('off');
  });

  it('stack indices count from 0 within a position', () => {
    const slots = buildInitialSlots(initialBoard());
    // White starts with 5 on point 13. Their stackIndex should be 0..4.
    const at13 = slots.filter((s) => s.side === 'white' && s.position === 13);
    const indices = at13.map((s) => s.stackIndex).sort((a, b) => a - b);
    expect(indices).toEqual([0, 1, 2, 3, 4]);
  });

  it('handles an empty board (no slots produced)', () => {
    const slots = buildInitialSlots(emptyBoard());
    expect(slots).toHaveLength(0);
  });
});

describe('checkerSlots — updateSlots: simple moves', () => {
  it('returns referentially-identical slots when the board is unchanged', () => {
    const board = initialBoard();
    const slots = buildInitialSlots(board);
    const next = updateSlots(slots, board);
    expect(next).toBe(slots);
  });

  it('moves the loser slot to the gainer position (point 24 -> 23)', () => {
    const before = initialBoard();
    const slots = buildInitialSlots(before);
    let after = before;
    after = removeChecker(after, 'white', 24);
    after = placeChecker(after, 'white', 23);
    const next = updateSlots(slots, after);
    // One slot moved from 24 to 23.
    const at24 = next.filter((s) => s.side === 'white' && s.position === 24);
    const at23 = next.filter((s) => s.side === 'white' && s.position === 23);
    expect(at24).toHaveLength(1);
    expect(at23).toHaveLength(1);
    // The slot identity at 23 should match one that was previously at 24.
    const movedSlot = at23[0]!;
    const wasAt24 = slots.some((s) => s.id === movedSlot.id && s.position === 24);
    expect(wasAt24).toBe(true);
  });

  it('animates a bear-off (point 1 -> off)', () => {
    let board = emptyBoard();
    const homePoints: Array<1 | 2 | 3 | 4 | 5 | 6> = [1, 2, 3, 4, 5, 6];
    for (const p of homePoints) {
      // Place 2 whites per home-board point — irrelevant to bear-off
      // legality at the rules-engine level, the slot module only diffs.
      board = placeChecker(board, 'white', p);
      board = placeChecker(board, 'white', p);
    }
    const slots = buildInitialSlots(board);
    let next = board;
    next = removeChecker(next, 'white', 1);
    next = placeChecker(next, 'white', 'off');
    const updated = updateSlots(slots, next);
    expect(updated.filter((s) => s.side === 'white' && s.position === 'off')).toHaveLength(1);
    expect(updated.filter((s) => s.side === 'white' && s.position === 1)).toHaveLength(1);
  });

  it('animates a bar entry (bar -> 23 for white)', () => {
    let board = emptyBoard();
    board = placeChecker(board, 'white', 'bar');
    const slots = buildInitialSlots(board);
    let next = board;
    next = removeChecker(next, 'white', 'bar');
    next = placeChecker(next, 'white', 23);
    const updated = updateSlots(slots, next);
    expect(updated).toHaveLength(1);
    expect(updated[0]?.position).toBe(23);
    // Slot identity is preserved.
    expect(updated[0]?.id).toBe(slots[0]?.id);
  });
});

describe('checkerSlots — updateSlots: hits', () => {
  it('animates both checkers in the same render (hitting + hit-to-bar)', () => {
    // White on point 8, black blot on point 5; white plays 8 -> 5 hitting.
    let board = emptyBoard();
    board = placeChecker(board, 'white', 8);
    board = placeChecker(board, 'black', 5);
    const slots = buildInitialSlots(board);
    // After the hit: white owns 5, black is on the bar.
    let after: Board = emptyBoard();
    after = placeChecker(after, 'white', 5);
    after = placeChecker(after, 'black', 'bar');
    const updated = updateSlots(slots, after);
    // White slot identity moved 8 -> 5; black slot identity moved 5 -> bar.
    const whiteAt5 = updated.find((s) => s.side === 'white' && s.position === 5);
    const blackAtBar = updated.find((s) => s.side === 'black' && s.position === 'bar');
    expect(whiteAt5).toBeDefined();
    expect(blackAtBar).toBeDefined();
    // Identity preserved.
    const origWhite = slots.find((s) => s.side === 'white' && s.position === 8)!;
    const origBlack = slots.find((s) => s.side === 'black' && s.position === 5)!;
    expect(whiteAt5?.id).toBe(origWhite.id);
    expect(blackAtBar?.id).toBe(origBlack.id);
  });
});

describe('checkerSlots — updateSlots: rebuild fallback', () => {
  it('falls back to buildInitialSlots when the diff is suspicious (e.g. NewGame reset)', () => {
    // Start from an arbitrary mid-game state, jump straight to an
    // empty board — multi-delta change forces rebuild.
    let mid = initialBoard();
    mid = removeChecker(mid, 'white', 24);
    mid = placeChecker(mid, 'white', 23);
    const slots = buildInitialSlots(mid);
    const empty = emptyBoard();
    const updated = updateSlots(slots, empty);
    // No slots survive — empty board produces no slots.
    expect(updated).toHaveLength(0);
  });

  it('rebuilds when a side gains and loses the same number of checkers but in incompatible positions (multi-delta)', () => {
    // Synthesise a "two moves at once" board jump for white; the
    // single-(loser, gainer) diff fails, triggering rebuild.
    let before = emptyBoard();
    before = placeChecker(before, 'white', 1);
    before = placeChecker(before, 'white', 2);
    const slots = buildInitialSlots(before);
    let after = emptyBoard();
    after = placeChecker(after, 'white', 3);
    after = placeChecker(after, 'white', 4);
    const updated = updateSlots(slots, after);
    // The post-diff slots should still describe the new board.
    expect(updated.filter((s) => s.position === 3)).toHaveLength(1);
    expect(updated.filter((s) => s.position === 4)).toHaveLength(1);
  });
});
