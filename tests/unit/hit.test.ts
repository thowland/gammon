/**
 * Hit semantics — focused unit tests on `applySingleMove`.
 *
 * Complement to `turnPlay.test.ts`: that file exercises the search
 * surface, this file pins down the per-move rule.
 */
import { describe, expect, it } from 'vitest';
import { applySingleMove } from '../../src/rules/turnPlay';
import { emptyBoard, placeChecker } from '../../src/rules/board';
import { BLOT_TO_HIT } from '../fixtures/positions';

describe('rules/turnPlay: hit semantics', () => {
  it('white hitting a black blot on a point clears the point and bumps black bar', () => {
    const b = BLOT_TO_HIT();
    const { board, hit } = applySingleMove(b, { from: 8, to: 5, die: 3 }, 'white');
    expect(hit).toBe(true);
    expect(board.points[5]).toEqual({ count: 1, side: 'white' });
    expect(board.bar.black).toBe(1);
    expect(board.bar.white).toBe(0);
    expect(board.points[8]).toEqual({ count: 0, side: null });
  });

  it('black hitting a white blot is symmetric — bumps white bar', () => {
    let b = emptyBoard();
    b = placeChecker(b, 'black', 17);
    b = placeChecker(b, 'white', 20);
    const { board, hit } = applySingleMove(b, { from: 17, to: 20, die: 3 }, 'black');
    expect(hit).toBe(true);
    expect(board.bar.white).toBe(1);
    expect(board.bar.black).toBe(0);
    expect(board.points[20]).toEqual({ count: 1, side: 'black' });
    expect(board.points[17]).toEqual({ count: 0, side: null });
  });

  it('moving onto an empty point — no hit, bar unchanged', () => {
    let b = emptyBoard();
    b = placeChecker(b, 'white', 8);
    const { board, hit } = applySingleMove(b, { from: 8, to: 5, die: 3 }, 'white');
    expect(hit).toBe(false);
    expect(board.points[5]).toEqual({ count: 1, side: 'white' });
    expect(board.bar.black).toBe(0);
    expect(board.bar.white).toBe(0);
  });

  it('moving onto own stack — stacks correctly, no hit', () => {
    let b = emptyBoard();
    b = placeChecker(b, 'white', 8);
    b = placeChecker(b, 'white', 5);
    const { board, hit } = applySingleMove(b, { from: 8, to: 5, die: 3 }, 'white');
    expect(hit).toBe(false);
    expect(board.points[5]).toEqual({ count: 2, side: 'white' });
    expect(board.bar.black).toBe(0);
  });

  it('hit from the bar is recorded — entering with die 5 onto opposing blot on 20', () => {
    let b = emptyBoard();
    b = placeChecker(b, 'white', 'bar');
    b = placeChecker(b, 'black', 20);
    // White re-enters: die d -> point 25 - d. Die 5 lands on 20.
    const { board, hit } = applySingleMove(b, { from: 'bar', to: 20, die: 5 }, 'white');
    expect(hit).toBe(true);
    expect(board.bar.white).toBe(0);
    expect(board.bar.black).toBe(1);
    expect(board.points[20]).toEqual({ count: 1, side: 'white' });
  });

  it('hit-related counts conserve total checkers per side', () => {
    const b = BLOT_TO_HIT();
    const before = totals(b);
    const { board } = applySingleMove(b, { from: 8, to: 5, die: 3 }, 'white');
    const after = totals(board);
    expect(after.white).toBe(before.white);
    expect(after.black).toBe(before.black);
  });
});

function totals(b: ReturnType<typeof emptyBoard>): { white: number; black: number } {
  let white = b.bar.white + b.off.white;
  let black = b.bar.black + b.off.black;
  for (let i = 1; i <= 24; i++) {
    const p = b.points[i];
    if (!p) continue;
    if (p.side === 'white') white += p.count;
    else if (p.side === 'black') black += p.count;
  }
  return { white, black };
}
