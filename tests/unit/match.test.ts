import { describe, expect, it } from 'vitest';
import {
  acceptDouble,
  applyGameResult,
  canOfferDouble,
  dropDouble,
  isMatchOver,
  matchWinner,
  newMatch,
  nextCubeValue,
  nextMatchForNewGame,
  offerDouble,
  type CubeValue,
  type MatchState,
} from '../../src/rules/match';
import type { GameResult } from '../../src/rules/win';

function res(
  winner: 'white' | 'black',
  type: 'normal' | 'gammon' | 'backgammon',
  points: 1 | 2 | 3
): GameResult {
  const loser = winner === 'white' ? 'black' : 'white';
  return { winner, loser, type, points };
}

describe('rules/match: newMatch', () => {
  it('produces a zero-zero score and the requested target', () => {
    const m = newMatch(7);
    expect(m.target).toBe(7);
    expect(m.score).toEqual({ white: 0, black: 0 });
    expect(m.cubeValue).toBe(1);
  });

  it('clamps an invalid target to 1', () => {
    expect(newMatch(0).target).toBe(1);
    expect(newMatch(-3).target).toBe(1);
    expect(newMatch(Number.NaN).target).toBe(1);
    expect(newMatch(Number.POSITIVE_INFINITY).target).toBe(1);
  });

  it('floors a non-integer target', () => {
    expect(newMatch(7.6).target).toBe(7);
    expect(newMatch(2.1).target).toBe(2);
  });
});

describe('rules/match: applyGameResult', () => {
  it('adds points to white when white wins', () => {
    const m = newMatch(7);
    const out = applyGameResult(m, res('white', 'normal', 1));
    expect(out.score).toEqual({ white: 1, black: 0 });
  });

  it('adds points to black when black wins', () => {
    const m = newMatch(7);
    const out = applyGameResult(m, res('black', 'gammon', 2));
    expect(out.score).toEqual({ white: 0, black: 2 });
  });

  it('preserves target and cube across application', () => {
    const m = newMatch(5);
    const out = applyGameResult(m, res('white', 'backgammon', 3));
    expect(out.target).toBe(5);
    expect(out.cubeValue).toBe(1);
  });

  it('accumulates correctly across several games', () => {
    let m = newMatch(7);
    m = applyGameResult(m, res('white', 'normal', 1));
    m = applyGameResult(m, res('black', 'gammon', 2));
    m = applyGameResult(m, res('white', 'backgammon', 3));
    m = applyGameResult(m, res('black', 'normal', 1));
    expect(m.score).toEqual({ white: 4, black: 3 });
  });

  it('multiplies points by cubeValue (Phase 1: cubeValue=1, no-op)', () => {
    // The placeholder behaviour: 1 * points == points. Any caller
    // mutating cubeValue would force a schema bump (per ADR-0008),
    // but the formula is the load-bearing fact this test pins.
    const m = newMatch(7);
    const out = applyGameResult(m, res('white', 'gammon', 2));
    expect(out.score.white).toBe(2 * m.cubeValue);
  });
});

describe('rules/match: isMatchOver', () => {
  it('false on a fresh match', () => {
    expect(isMatchOver(newMatch(7))).toBe(false);
  });

  it('false when neither side has reached the target', () => {
    const m: MatchState = {
      target: 7,
      score: { white: 6, black: 5 },
      cubeValue: 1,
      cubeOwner: 'center',
      pendingOffer: null,
      isCrawfordGame: false,
      postCrawford: false,
    };
    expect(isMatchOver(m)).toBe(false);
  });

  it('true when white reaches the target', () => {
    const m: MatchState = {
      target: 7,
      score: { white: 7, black: 4 },
      cubeValue: 1,
      cubeOwner: 'center',
      pendingOffer: null,
      isCrawfordGame: false,
      postCrawford: false,
    };
    expect(isMatchOver(m)).toBe(true);
  });

  it('true when black reaches the target', () => {
    const m: MatchState = {
      target: 5,
      score: { white: 2, black: 5 },
      cubeValue: 1,
      cubeOwner: 'center',
      pendingOffer: null,
      isCrawfordGame: false,
      postCrawford: false,
    };
    expect(isMatchOver(m)).toBe(true);
  });

  it('true on overshoot — score exceeds target', () => {
    const m: MatchState = {
      target: 1,
      score: { white: 2, black: 0 },
      cubeValue: 1,
      cubeOwner: 'center',
      pendingOffer: null,
      isCrawfordGame: false,
      postCrawford: false,
    };
    expect(isMatchOver(m)).toBe(true);
  });
});

describe('rules/match: matchWinner', () => {
  it('null on a fresh match', () => {
    expect(matchWinner(newMatch(7))).toBeNull();
  });

  it('returns white when white reaches the target', () => {
    const m: MatchState = {
      target: 7,
      score: { white: 7, black: 4 },
      cubeValue: 1,
      cubeOwner: 'center',
      pendingOffer: null,
      isCrawfordGame: false,
      postCrawford: false,
    };
    expect(matchWinner(m)).toBe('white');
  });

  it('returns black when black reaches the target', () => {
    const m: MatchState = {
      target: 7,
      score: { white: 4, black: 9 },
      cubeValue: 1,
      cubeOwner: 'center',
      pendingOffer: null,
      isCrawfordGame: false,
      postCrawford: false,
    };
    expect(matchWinner(m)).toBe('black');
  });

  it('returns the higher score when both somehow exceeded the target', () => {
    // Defensive — the reducer never produces this shape, but the
    // function should still be deterministic.
    const m: MatchState = {
      target: 1,
      score: { white: 2, black: 5 },
      cubeValue: 1,
      cubeOwner: 'center',
      pendingOffer: null,
      isCrawfordGame: false,
      postCrawford: false,
    };
    expect(matchWinner(m)).toBe('black');
  });

  it('white wins on a tie at or above target (defensive determinism)', () => {
    const m: MatchState = {
      target: 1,
      score: { white: 2, black: 2 },
      cubeValue: 1,
      cubeOwner: 'center',
      pendingOffer: null,
      isCrawfordGame: false,
      postCrawford: false,
    };
    expect(matchWinner(m)).toBe('white');
  });
});

describe('rules/match: gammon and backgammon scoring math', () => {
  it('gammon awards 2 points', () => {
    const m = applyGameResult(newMatch(7), res('white', 'gammon', 2));
    expect(m.score.white).toBe(2);
  });

  it('backgammon awards 3 points', () => {
    const m = applyGameResult(newMatch(7), res('black', 'backgammon', 3));
    expect(m.score.black).toBe(3);
  });

  it('a gammon-and-backgammon sequence accumulates correctly to victory', () => {
    let m = newMatch(5);
    m = applyGameResult(m, res('white', 'gammon', 2));
    expect(isMatchOver(m)).toBe(false);
    m = applyGameResult(m, res('white', 'backgammon', 3));
    expect(m.score.white).toBe(5);
    expect(isMatchOver(m)).toBe(true);
    expect(matchWinner(m)).toBe('white');
  });
});

describe('rules/match: score-overflow at target=1', () => {
  it('a 2-point gammon at target=1 ends the match with the winner correctly named', () => {
    const m = applyGameResult(newMatch(1), res('white', 'gammon', 2));
    expect(isMatchOver(m)).toBe(true);
    expect(matchWinner(m)).toBe('white');
    // Overshoot is allowed — we don't clamp.
    expect(m.score.white).toBe(2);
  });

  it('a 3-point backgammon at target=1 ends the match with the winner correctly named', () => {
    const m = applyGameResult(newMatch(1), res('black', 'backgammon', 3));
    expect(isMatchOver(m)).toBe(true);
    expect(matchWinner(m)).toBe('black');
    expect(m.score.black).toBe(3);
  });

  it('a normal win at target=1 ends the match with the winner correctly named', () => {
    const m = applyGameResult(newMatch(1), res('white', 'normal', 1));
    expect(isMatchOver(m)).toBe(true);
    expect(matchWinner(m)).toBe('white');
    expect(m.score.white).toBe(1);
  });
});

describe('rules/match: cube — nextCubeValue', () => {
  it('doubles each step', () => {
    const seq: CubeValue[] = [1, 2, 4, 8, 16, 32, 64];
    for (let i = 0; i < seq.length - 1; i++) {
      expect(nextCubeValue(seq[i]!)).toBe(seq[i + 1]);
    }
  });
  it('caps at 64', () => {
    expect(nextCubeValue(64)).toBe(64);
  });
});

describe('rules/match: cube — canOfferDouble / offerDouble / acceptDouble / dropDouble', () => {
  it('canOfferDouble: true on fresh match for either side', () => {
    const m = newMatch(7);
    expect(canOfferDouble(m, 'white')).toBe(true);
    expect(canOfferDouble(m, 'black')).toBe(true);
  });

  it('canOfferDouble: false when a side does not own the cube', () => {
    const m: MatchState = { ...newMatch(7), cubeValue: 2, cubeOwner: 'white' };
    expect(canOfferDouble(m, 'white')).toBe(true);
    expect(canOfferDouble(m, 'black')).toBe(false);
  });

  it('canOfferDouble: false during Crawford game', () => {
    const m: MatchState = { ...newMatch(7), isCrawfordGame: true };
    expect(canOfferDouble(m, 'white')).toBe(false);
    expect(canOfferDouble(m, 'black')).toBe(false);
  });

  it('canOfferDouble: false when an offer is already pending', () => {
    const offered = offerDouble(newMatch(7), 'white');
    expect(canOfferDouble(offered, 'white')).toBe(false);
    expect(canOfferDouble(offered, 'black')).toBe(false);
  });

  it('canOfferDouble: false at cube 64 (no further doubling)', () => {
    const m: MatchState = { ...newMatch(7), cubeValue: 64, cubeOwner: 'white' };
    expect(canOfferDouble(m, 'white')).toBe(false);
  });

  it('offerDouble records who offered and the proposed value', () => {
    const m = offerDouble(newMatch(7), 'white');
    expect(m.pendingOffer).toEqual({ offeredBy: 'white', proposedValue: 2 });
  });

  it('acceptDouble doubles the cube and transfers ownership to the recipient', () => {
    const offered = offerDouble(newMatch(7), 'white');
    const accepted = acceptDouble(offered);
    expect(accepted.cubeValue).toBe(2);
    expect(accepted.cubeOwner).toBe('black');
    expect(accepted.pendingOffer).toBeNull();
  });

  it('dropDouble produces a 1-point GameResult for the offerer (× current cubeValue)', () => {
    // Cube at 2 owned by white. White offers (proposed 4). Black drops.
    // Stake: white wins 2 points (cubeValue × 1).
    const m: MatchState = { ...newMatch(7), cubeValue: 2, cubeOwner: 'white' };
    const offered = offerDouble(m, 'white');
    const { match: cleared, result } = dropDouble(offered);
    expect(result.winner).toBe('white');
    expect(result.points).toBe(1);
    expect(cleared.pendingOffer).toBeNull();
    const final = applyGameResult(cleared, result);
    expect(final.score.white).toBe(2);
  });
});

describe('rules/match: nextMatchForNewGame — Crawford transitions', () => {
  it('triggers Crawford when a side reaches target-1', () => {
    const after: MatchState = { ...newMatch(7), score: { white: 6, black: 3 } };
    const next = nextMatchForNewGame(after);
    expect(next.isCrawfordGame).toBe(true);
    expect(next.postCrawford).toBe(false);
  });

  it('moves to post-Crawford after the Crawford game is played', () => {
    const crawfordOver: MatchState = {
      ...newMatch(7),
      score: { white: 6, black: 3 },
      isCrawfordGame: true,
    };
    const next = nextMatchForNewGame(crawfordOver);
    expect(next.isCrawfordGame).toBe(false);
    expect(next.postCrawford).toBe(true);
  });

  it('resets cube to 1/centre and clears any pending offer', () => {
    const m: MatchState = {
      ...newMatch(7),
      cubeValue: 4,
      cubeOwner: 'white',
      pendingOffer: { offeredBy: 'white', proposedValue: 8 },
    };
    const next = nextMatchForNewGame(m);
    expect(next.cubeValue).toBe(1);
    expect(next.cubeOwner).toBe('center');
    expect(next.pendingOffer).toBeNull();
  });

  it('does not re-trigger Crawford in post-Crawford games', () => {
    const m: MatchState = {
      ...newMatch(7),
      score: { white: 6, black: 5 },
      postCrawford: true,
    };
    const next = nextMatchForNewGame(m);
    expect(next.isCrawfordGame).toBe(false);
    expect(next.postCrawford).toBe(true);
  });
});

describe('rules/match: applyGameResult honours cubeValue', () => {
  it('awards points × cubeValue', () => {
    const m: MatchState = { ...newMatch(11), cubeValue: 4, cubeOwner: 'black' };
    const out = applyGameResult(m, { winner: 'black', loser: 'white', type: 'gammon', points: 2 });
    expect(out.score.black).toBe(8);
  });
});
