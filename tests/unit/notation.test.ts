import { describe, expect, it } from 'vitest';
import { notateTurn } from '../../src/rules/notation';
import type { SingleMove } from '../../src/rules/moves';

describe('notation: empty turn', () => {
  it('renders (no play) when no moves were played', () => {
    expect(notateTurn([], 'white', [])).toBe('(no play)');
  });
});

describe('notation: simple white moves', () => {
  it('renders a single white move', () => {
    const moves: SingleMove[] = [{ from: 8, to: 5, die: 3 }];
    expect(notateTurn(moves, 'white', [false])).toBe('8/5');
  });

  it('renders two distinct white moves space-separated', () => {
    const moves: SingleMove[] = [
      { from: 8, to: 5, die: 3 },
      { from: 6, to: 1, die: 5 },
    ];
    expect(notateTurn(moves, 'white', [false, false])).toBe('8/5 6/1');
  });
});

describe('notation: hits', () => {
  it('appends * to a hit destination', () => {
    const moves: SingleMove[] = [{ from: 8, to: 5, die: 3 }];
    expect(notateTurn(moves, 'white', [true])).toBe('8/5*');
  });

  it('only appends * to the hitting move, not its sibling', () => {
    const moves: SingleMove[] = [
      { from: 8, to: 5, die: 3 },
      { from: 13, to: 11, die: 2 },
    ];
    expect(notateTurn(moves, 'white', [true, false])).toBe('8/5* 13/11');
  });
});

describe('notation: bar entry', () => {
  it('uses 25 as the source for white bar entries', () => {
    const moves: SingleMove[] = [{ from: 'bar', to: 22, die: 3 }];
    expect(notateTurn(moves, 'white', [false])).toBe('25/22');
  });

  it('hits on bar entry produce 25/22*', () => {
    const moves: SingleMove[] = [{ from: 'bar', to: 22, die: 3 }];
    expect(notateTurn(moves, 'white', [true])).toBe('25/22*');
  });

  it('uses 0 as the source for black bar entries', () => {
    const moves: SingleMove[] = [{ from: 'bar', to: 3, die: 3 }];
    expect(notateTurn(moves, 'black', [false])).toBe('0/3');
  });
});

describe('notation: bear-off', () => {
  it("renders 'Off' as the destination", () => {
    const moves: SingleMove[] = [{ from: 6, to: 'off', die: 6 }];
    expect(notateTurn(moves, 'white', [false])).toBe('6/Off');
  });

  it('handles multiple bear-offs in one turn', () => {
    const moves: SingleMove[] = [
      { from: 6, to: 'off', die: 6 },
      { from: 5, to: 'off', die: 5 },
    ];
    expect(notateTurn(moves, 'white', [false, false])).toBe('6/Off 5/Off');
  });
});

describe('notation: doubles compaction', () => {
  it('compacts identical (from, to, hit) tuples', () => {
    const moves: SingleMove[] = [
      { from: 6, to: 5, die: 1 },
      { from: 6, to: 5, die: 1 },
      { from: 6, to: 5, die: 1 },
      { from: 6, to: 5, die: 1 },
    ];
    expect(notateTurn(moves, 'white', [false, false, false, false])).toBe('6/5(4)');
  });

  it('compacts only consecutive identical tuples', () => {
    const moves: SingleMove[] = [
      { from: 6, to: 5, die: 1 },
      { from: 6, to: 5, die: 1 },
      { from: 8, to: 7, die: 1 },
      { from: 6, to: 5, die: 1 },
    ];
    expect(notateTurn(moves, 'white', [false, false, false, false])).toBe('6/5(2) 8/7 6/5');
  });

  it('does not compact differing hit decorations', () => {
    const moves: SingleMove[] = [
      { from: 6, to: 5, die: 1 },
      { from: 6, to: 5, die: 1 },
    ];
    expect(notateTurn(moves, 'white', [true, false])).toBe('6/5* 6/5');
  });
});

describe('notation: black moves', () => {
  it('renders simple black moves', () => {
    const moves: SingleMove[] = [
      { from: 1, to: 5, die: 4 },
      { from: 12, to: 18, die: 6 },
    ];
    expect(notateTurn(moves, 'black', [false, false])).toBe('1/5 12/18');
  });
});

describe('notation: defensive (off as source / bar as destination)', () => {
  it('renders Off as the source token (illegal but total)', () => {
    const moves: SingleMove[] = [{ from: 'off', to: 24, die: 1 }];
    expect(notateTurn(moves, 'white', [false])).toBe('Off/24');
  });

  it('renders Bar as the destination token (illegal but total)', () => {
    const moves: SingleMove[] = [{ from: 1, to: 'bar', die: 1 }];
    expect(notateTurn(moves, 'white', [false])).toBe('1/Bar');
  });

  it('hits default to false when the parallel array is short', () => {
    const moves: SingleMove[] = [
      { from: 8, to: 5, die: 3 },
      { from: 6, to: 4, die: 2 },
    ];
    // Pass a short hits array; index 1 should default to false.
    expect(notateTurn(moves, 'white', [true])).toBe('8/5* 6/4');
  });
});
