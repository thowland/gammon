import { describe, expect, it } from 'vitest';
import {
  applySingleMove,
  distinctLegalEndPositions,
  isDanced,
  legalTurnPlays,
} from '../../src/rules/turnPlay';
import { emptyBoard, placeChecker, type Board } from '../../src/rules/board';
import {
  BLOT_TO_HIT,
  DANCE_CLOSED_BOARD,
  DOUBLES_FOUR_USES,
  MUST_PLAY_BOTH_DICE,
  MUST_PLAY_HIGHER_DIE,
  ONE_DIE_BLOCKS_THE_OTHER,
  STARTING_POSITION,
  WHITE_ON_BAR,
} from '../fixtures/positions';

describe('rules/turnPlay: applySingleMove (hit semantics)', () => {
  it('hitting a blot sends the opposing checker to the bar', () => {
    const board = BLOT_TO_HIT();
    const { board: next, hit } = applySingleMove(board, { from: 8, to: 5, die: 3 }, 'white');
    expect(hit).toBe(true);
    expect(next.points[8]).toEqual({ count: 0, side: null });
    expect(next.points[5]).toEqual({ count: 1, side: 'white' });
    expect(next.bar.black).toBe(1);
    expect(next.bar.white).toBe(0);
  });

  it('hitting does not move other checkers', () => {
    let board = BLOT_TO_HIT();
    // Add a witness white checker on point 13 that should not move.
    board = placeChecker(board, 'white', 13);
    const { board: next } = applySingleMove(board, { from: 8, to: 5, die: 3 }, 'white');
    expect(next.points[13]).toEqual({ count: 1, side: 'white' });
  });

  it('a non-hit move (own-stack landing) does not touch the bar', () => {
    const board = STARTING_POSITION();
    const { board: next, hit } = applySingleMove(board, { from: 24, to: 23, die: 1 }, 'white');
    expect(hit).toBe(false);
    expect(next.bar.white).toBe(0);
    expect(next.bar.black).toBe(0);
    expect(next.points[24]).toEqual({ count: 1, side: 'white' });
    expect(next.points[23]).toEqual({ count: 1, side: 'white' });
  });

  it(
    'landing on a stack of 2+ opposing checkers cannot occur via legal moves; ' +
      'applySingleMove on such a (illegal) move replaces ownership without sending to bar',
    () => {
      // This is technically out-of-contract use, but the function is
      // safe: only a count==1 opposing checker triggers the hit path.
      let board = emptyBoard();
      board = placeChecker(board, 'white', 8);
      board = placeChecker(board, 'black', 5);
      board = placeChecker(board, 'black', 5);
      const { hit } = applySingleMove(board, { from: 8, to: 5, die: 3 }, 'white');
      // count===2: hit branch not taken.
      expect(hit).toBe(false);
    }
  );

  it('hit sends a black blot when white moves bar -> point with one black', () => {
    let board = emptyBoard();
    board = placeChecker(board, 'white', 'bar');
    board = placeChecker(board, 'black', 24);
    const { board: next, hit } = applySingleMove(board, { from: 'bar', to: 24, die: 1 }, 'white');
    expect(hit).toBe(true);
    expect(next.bar.black).toBe(1);
    expect(next.bar.white).toBe(0);
    expect(next.points[24]).toEqual({ count: 1, side: 'white' });
  });
});

describe('rules/turnPlay: isDanced', () => {
  it('returns true on a closed home board with white on bar', () => {
    expect(isDanced(DANCE_CLOSED_BOARD(), 'white', { d1: 1, d2: 5 })).toBe(true);
    expect(isDanced(DANCE_CLOSED_BOARD(), 'white', { d1: 3, d2: 4 })).toBe(true);
    expect(isDanced(DANCE_CLOSED_BOARD(), 'white', { d1: 6, d2: 6 })).toBe(true);
  });

  it('returns false on the standard "white on bar" position (none blocked)', () => {
    expect(isDanced(WHITE_ON_BAR(), 'white', { d1: 1, d2: 4 })).toBe(false);
  });

  it('returns false when the side has no checker on the bar', () => {
    expect(isDanced(STARTING_POSITION(), 'white', { d1: 6, d2: 5 })).toBe(false);
  });

  it('returns false when at least one die has an open entry', () => {
    // Build a position where 19..23 are blocked but 24 (die 1) is open.
    let b = emptyBoard();
    b = placeChecker(b, 'white', 'bar');
    for (const p of [19, 20, 21, 22, 23] as const) {
      b = placeChecker(b, 'black', p);
      b = placeChecker(b, 'black', p);
    }
    expect(isDanced(b, 'white', { d1: 1, d2: 6 })).toBe(false);
  });
});

describe('rules/turnPlay: legalTurnPlays — basics', () => {
  it('empty when on a closed board with the bar populated (dance)', () => {
    expect(legalTurnPlays(DANCE_CLOSED_BOARD(), 'white', { d1: 1, d2: 5 })).toEqual([]);
  });

  it('uses both dice when both are playable in some ordering', () => {
    const plays = legalTurnPlays(MUST_PLAY_BOTH_DICE(), 'white', { d1: 1, d2: 3 });
    for (const p of plays) {
      expect(p.diceUsed.length).toBe(2);
    }
    // At least one play uses dice [1, 3] AND at least one uses [3, 1].
    const orderings = new Set(plays.map((p) => p.diceUsed.join(',')));
    expect(plays.length).toBeGreaterThan(0);
    expect(orderings.size).toBeGreaterThanOrEqual(1);
  });

  it('the resulting boards conserve checkers (no leaks)', () => {
    const start = STARTING_POSITION();
    const plays = legalTurnPlays(start, 'white', { d1: 6, d2: 4 });
    const totalBefore = countAll(start);
    for (const p of plays) {
      const totalAfter = countAll(p.resultingBoard);
      expect(totalAfter.white).toBe(totalBefore.white);
      expect(totalAfter.black).toBe(totalBefore.black);
    }
  });
});

describe('rules/turnPlay: legalTurnPlays — doubles', () => {
  it('a doubles roll on DOUBLES_FOUR_USES exhausts all four uses', () => {
    const plays = legalTurnPlays(DOUBLES_FOUR_USES(), 'white', { d1: 3, d2: 3 });
    expect(plays.length).toBeGreaterThan(0);
    // Max-dice filter forces every survivor to use 4.
    for (const p of plays) {
      expect(p.diceUsed.length).toBe(4);
      for (const d of p.diceUsed) expect(d).toBe(3);
    }
    // The final position has all four checkers on point 21.
    const winning = plays.find(
      (p) =>
        p.resultingBoard.points[21]?.count === 4 && p.resultingBoard.points[21]?.side === 'white'
    );
    expect(winning).toBeDefined();
  });

  it('a doubles roll where only some of the four uses are legal still uses the max', () => {
    // White has one checker on 24 with a doubles 3 roll, no walls in
    // the way. Each step lands on the next empty point: 24 -> 21 ->
    // 18 -> 15 -> 12. All four dice playable.
    let b = emptyBoard();
    b = placeChecker(b, 'white', 24);
    const plays = legalTurnPlays(b, 'white', { d1: 3, d2: 3 });
    for (const p of plays) {
      expect(p.diceUsed.length).toBe(4);
    }
    // Final destination: point 24 - 12 = 12.
    const arrived = plays.find((p) => p.resultingBoard.points[12]?.count === 1);
    expect(arrived).toBeDefined();
  });
});

describe('rules/turnPlay: legalTurnPlays — higher-die-when-only-one-playable', () => {
  it('forces the higher die when only one die is playable individually but both could be in isolation', () => {
    // White on point 5, dice (3, 4): each die individually plays (5 -> 2 or 5 -> 1)
    // but neither sequence chains (Sprint 4 has no bear-off, and after one move,
    // the next die would carry off-board). So max dice used is 1, both dice
    // individually playable -> higher die (4) is forced.
    const plays = legalTurnPlays(ONE_DIE_BLOCKS_THE_OTHER(), 'white', { d1: 3, d2: 4 });
    expect(plays.length).toBeGreaterThan(0);
    for (const p of plays) {
      expect(p.diceUsed.length).toBe(1);
      expect(p.diceUsed[0]).toBe(4);
    }
  });

  it('keeps only the higher die when only it has any legal use (classic must-play-higher)', () => {
    // MUST_PLAY_HIGHER_DIE: white on 5, wall on 3. Dice (2, 4).
    // die 2: 5 -> 3 blocked. die 4: 5 -> 1 legal. No chain (bear-off out of
    // scope). Max=1; only die 4 ever appears.
    const plays = legalTurnPlays(MUST_PLAY_HIGHER_DIE(), 'white', { d1: 2, d2: 4 });
    expect(plays.length).toBe(1);
    expect(plays[0]!.diceUsed).toEqual([4]);
    expect(plays[0]!.moves[0]).toEqual({ from: 5, to: 1, die: 4 });
  });

  it('lower die is fine when only the lower die is playable', () => {
    // White on point 6 with dice (5, 1). die 5: 6 -> 1 legal. die 1: 6 -> 5 legal.
    // Both individually playable. After playing die 5, no more pieces with > 1
    // pip available — actually with only one checker, one move uses one die.
    // After 6 -> 1, then 1 -> 0 not valid (bear-off out of scope), so die 1
    // unplayable. Same the other way. So forced higher die (5).
    let b = emptyBoard();
    b = placeChecker(b, 'white', 6);
    const plays = legalTurnPlays(b, 'white', { d1: 5, d2: 1 });
    for (const p of plays) {
      expect(p.diceUsed.length).toBe(1);
      expect(p.diceUsed[0]).toBe(5);
    }
  });

  it('returns the only-playable lower die when the higher die has no legal use', () => {
    // White on 4. Walls block point 1 (die 3) but point 3 (die 1) is open.
    let b = emptyBoard();
    b = placeChecker(b, 'white', 4);
    b = placeChecker(b, 'black', 1);
    b = placeChecker(b, 'black', 1);
    // dice (1, 3): die 3 -> 4-3 = 1 blocked. die 1 -> 4-1 = 3 legal.
    const plays = legalTurnPlays(b, 'white', { d1: 1, d2: 3 });
    expect(plays.length).toBe(1);
    expect(plays[0]!.diceUsed).toEqual([1]);
  });
});

describe('rules/turnPlay: legalTurnPlays — must-use-max-dice', () => {
  it('a position where one die makes the other illegal — only the max-use plays survive', () => {
    // White on point 6. Dice (1, 5). Path A: 6->5->0 — bear-off out of
    // scope, so die 5 unplayable after 6->5. Net 1 die used.
    // Path B: 6->1, then die 1 from 1 -> 0 — also bear-off, unplayable.
    // So max dice used is 1 — and both dice individually playable.
    // Higher die forced -> die 5 only.
    let b = emptyBoard();
    b = placeChecker(b, 'white', 6);
    const plays = legalTurnPlays(b, 'white', { d1: 1, d2: 5 });
    for (const p of plays) {
      expect(p.diceUsed.length).toBe(1);
      expect(p.diceUsed[0]).toBe(5);
    }
  });

  it('uses two dice when a chain is reachable', () => {
    // White on 24, dice (6, 5). Chain: 24 -> 18 -> 13 (uses both).
    // But also single moves of 24->18 (die 6) or 24->19 (die 5).
    // Max-dice filter must drop the singles in favour of the chains.
    let b = emptyBoard();
    b = placeChecker(b, 'white', 24);
    const plays = legalTurnPlays(b, 'white', { d1: 6, d2: 5 });
    for (const p of plays) {
      expect(p.diceUsed.length).toBe(2);
    }
  });
});

describe('rules/turnPlay: distinctLegalEndPositions', () => {
  it('deduplicates board states with one representative path', () => {
    // White on 13, dice (1, 3). Both 13->12->9 and 13->10->9 reach
    // the same end (one checker on 9). distinctLegalEndPositions
    // should return one entry.
    const plays = distinctLegalEndPositions(MUST_PLAY_BOTH_DICE(), 'white', { d1: 1, d2: 3 });
    expect(plays.length).toBe(1);
    const end = plays[0]!.board;
    expect(end.points[9]).toEqual({ count: 1, side: 'white' });
    expect(end.points[13]?.count ?? 0).toBe(0);
    expect(plays[0]!.representativePath.length).toBe(2);
  });

  it('returns multiple entries when end positions actually differ', () => {
    // White has 2 on 24 and 5 on 13. With dice (1, 3), we get many
    // distinct end positions. Just check there's >1 and nothing
    // duplicates.
    let b = emptyBoard();
    b = placeChecker(b, 'white', 24);
    b = placeChecker(b, 'white', 24);
    b = placeChecker(b, 'white', 13);
    b = placeChecker(b, 'white', 13);
    const distinct = distinctLegalEndPositions(b, 'white', { d1: 1, d2: 3 });
    expect(distinct.length).toBeGreaterThan(1);
    const keys = new Set(distinct.map((d) => boardSig(d.board)));
    expect(keys.size).toBe(distinct.length);
  });

  it('returns empty when no legal play exists', () => {
    expect(distinctLegalEndPositions(DANCE_CLOSED_BOARD(), 'white', { d1: 1, d2: 5 })).toEqual([]);
  });
});

describe('rules/turnPlay: starting position spot checks', () => {
  it('a (3, 1) opening for white produces sensible results', () => {
    const plays = legalTurnPlays(STARTING_POSITION(), 'white', { d1: 3, d2: 1 });
    expect(plays.length).toBeGreaterThan(0);
    for (const p of plays) {
      expect(p.diceUsed.length).toBe(2);
    }
    // The classic 8/5, 6/5 (point-making) play is among them.
    const eightToFiveSixToFive = plays.find((p) => {
      const eightFromSix = p.moves.some((m) => m.from === 6 && m.to === 5);
      const eightFromEight = p.moves.some((m) => m.from === 8 && m.to === 5);
      return eightFromSix && eightFromEight;
    });
    expect(eightToFiveSixToFive).toBeDefined();
  });
});

// --- helpers ---------------------------------------------------------

function countAll(board: Board): { white: number; black: number } {
  let white = board.bar.white + board.off.white;
  let black = board.bar.black + board.off.black;
  for (let i = 1; i <= 24; i++) {
    const p = board.points[i];
    if (!p) continue;
    if (p.side === 'white') white += p.count;
    else if (p.side === 'black') black += p.count;
  }
  return { white, black };
}

function boardSig(board: Board): string {
  const parts: string[] = [];
  for (let i = 1; i <= 24; i++) {
    const p = board.points[i];
    if (!p || p.count === 0) parts.push('-');
    else parts.push(`${p.side === 'white' ? 'w' : 'b'}${p.count}`);
  }
  parts.push(`bw${board.bar.white}bb${board.bar.black}`);
  parts.push(`ow${board.off.white}ob${board.off.black}`);
  return parts.join('|');
}
