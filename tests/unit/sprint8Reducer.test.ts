import { describe, expect, it } from 'vitest';
import { initialGameState, reduce } from '../../src/state/game';
import { withRolledDice } from '../fixtures/state';
import { seededRng } from '../../src/dice/rng';

describe('Sprint 8 reducer: SetSetting', () => {
  it('toggles a boolean setting', () => {
    const s = initialGameState();
    expect(s.settings.pipCountVisible).toBe(true);
    const next = reduce(
      s,
      { type: 'SetSetting', key: 'pipCountVisible', value: false },
      seededRng(1)
    );
    expect(next.settings.pipCountVisible).toBe(false);
    // Other settings untouched.
    expect(next.settings.moveLogVisible).toBe(true);
  });

  it('rejects non-boolean values for boolean keys', () => {
    const s = initialGameState();
    const next = reduce(
      s,
      { type: 'SetSetting', key: 'soundEnabled', value: 'on' as unknown as boolean },
      seededRng(1)
    );
    expect(next).toBe(s);
  });

  it("accepts theme = 'traditional'", () => {
    const s = initialGameState();
    const next = reduce(
      s,
      { type: 'SetSetting', key: 'theme', value: 'traditional' },
      seededRng(1)
    );
    // Theme is the only valid value; setting it is a no-op-equivalent
    // but the action goes through.
    expect(next.settings.theme).toBe('traditional');
  });

  it('rejects unknown theme values', () => {
    const s = initialGameState();
    const next = reduce(
      s,
      { type: 'SetSetting', key: 'theme', value: 'wood' as unknown as 'traditional' },
      seededRng(1)
    );
    expect(next).toBe(s);
  });
});

describe('Sprint 8 reducer: ResetStats', () => {
  it('resets the stats object to empty', () => {
    const s = {
      ...initialGameState(),
      stats: {
        beginner: { gamesPlayed: 5, gamesWon: 3, pointsForHuman: 6, pointsForAI: 4 },
        intermediate: { gamesPlayed: 0, gamesWon: 0, pointsForHuman: 0, pointsForAI: 0 },
        expert: { gamesPlayed: 0, gamesWon: 0, pointsForHuman: 0, pointsForAI: 0 },
        'expert-plus': { gamesPlayed: 0, gamesWon: 0, pointsForHuman: 0, pointsForAI: 0 },
      },
    };
    const next = reduce(s, { type: 'ResetStats' }, seededRng(1));
    expect(next.stats.beginner.gamesPlayed).toBe(0);
    expect(next.stats.beginner.gamesWon).toBe(0);
  });
});

describe('Sprint 8 reducer: Resign', () => {
  it('produces a normal-win for the AI side and updates match', () => {
    const s = initialGameState();
    const next = reduce(s, { type: 'Resign' }, seededRng(1));
    expect(next.gameResult).toEqual({
      winner: 'black',
      loser: 'white',
      type: 'normal',
      points: 1,
    });
    expect(next.match.score).toEqual({ white: 0, black: 1 });
  });

  it('updates stats per difficulty', () => {
    const s = { ...initialGameState(), aiDifficulty: 'expert' as const };
    const next = reduce(s, { type: 'Resign' }, seededRng(1));
    expect(next.stats.expert).toEqual({
      gamesPlayed: 1,
      gamesWon: 0,
      pointsForHuman: 0,
      pointsForAI: 1,
    });
  });

  it('appends (resign) to the move log', () => {
    const s = initialGameState();
    const next = reduce(s, { type: 'Resign' }, seededRng(1));
    expect(next.moveLog[next.moveLog.length - 1]).toBe('(resign)');
  });

  it('clears the in-flight turn state', () => {
    const s = withRolledDice(3, 4);
    const next = reduce(s, { type: 'Resign' }, seededRng(1));
    expect(next.dice).toBeNull();
    expect(next.diceRemaining).toEqual([]);
    expect(next.turnSnapshots).toEqual([]);
  });

  it('rejects when the game is already over', () => {
    const s = {
      ...initialGameState(),
      gameResult: {
        winner: 'white' as const,
        loser: 'black' as const,
        type: 'normal' as const,
        points: 1 as const,
      },
    };
    const next = reduce(s, { type: 'Resign' }, seededRng(1));
    expect(next).toBe(s);
  });

  it('Resign during AI turn produces same outcome (human loses)', () => {
    const s = { ...initialGameState(), sideToMove: 'black' as const };
    const next = reduce(s, { type: 'Resign' }, seededRng(1));
    // Human is white; resigning -> black (AI) wins.
    expect(next.gameResult?.winner).toBe('black');
  });
});

describe('Sprint 8 reducer: previousDice + move log on EndTurn', () => {
  it('moves dice into previousDice on EndTurn', () => {
    // Set up a state with no legal moves so EndTurn is allowed
    // immediately after a roll. Easiest: white has all 15 in home and
    // can't bear off because dice 1,2 won't reach the highest occupied
    // point — actually, simpler: set diceRemaining to [] manually.
    const s = withRolledDice(3, 4);
    // Force diceRemaining to empty so canExtendTurn returns false.
    const ready = { ...s, diceRemaining: [] };
    const next = reduce(ready, { type: 'EndTurn' }, seededRng(1));
    expect(next.previousDice).toEqual({ d1: 3, d2: 4 });
    expect(next.dice).toBeNull();
    // Move log gained an entry — empty turnMoves ⇒ "(no play)".
    expect(next.moveLog[next.moveLog.length - 1]).toBe('(no play)');
  });
});

describe('Sprint 8 reducer: NewGame / NewMatch preserve settings & stats', () => {
  it('NewGame preserves settings and stats', () => {
    const s = {
      ...initialGameState(),
      settings: { ...initialGameState().settings, pipCountVisible: false },
      stats: {
        ...initialGameState().stats,
        beginner: { gamesPlayed: 7, gamesWon: 3, pointsForHuman: 5, pointsForAI: 6 },
      },
    };
    const next = reduce(s, { type: 'NewGame' }, seededRng(1));
    expect(next.settings.pipCountVisible).toBe(false);
    expect(next.stats.beginner.gamesPlayed).toBe(7);
    // moveLog and previousDice reset.
    expect(next.moveLog).toEqual([]);
    expect(next.previousDice).toBeNull();
  });

  it('NewMatch preserves settings and stats', () => {
    const s = {
      ...initialGameState(),
      settings: { ...initialGameState().settings, soundEnabled: true },
      stats: {
        ...initialGameState().stats,
        intermediate: { gamesPlayed: 2, gamesWon: 1, pointsForHuman: 1, pointsForAI: 2 },
      },
      match: {
        target: 7,
        score: { white: 3, black: 2 },
        cubeValue: 1 as const,
        cubeOwner: 'center' as const,
        pendingOffer: null,
        isCrawfordGame: false,
        postCrawford: false,
      },
    };
    const next = reduce(s, { type: 'NewMatch' }, seededRng(1));
    expect(next.settings.soundEnabled).toBe(true);
    expect(next.stats.intermediate.gamesPlayed).toBe(2);
    // Match score reset.
    expect(next.match.score).toEqual({ white: 0, black: 0 });
  });
});

describe('Sprint 8 reducer: stats accumulate when a game ends via MoveChecker', () => {
  it('updates stats when bearing off the 15th checker', () => {
    // Reproduce the bear-off-to-finish setup from existing tests.
    const points = Array.from({ length: 25 }, () => ({
      count: 0,
      side: null as 'white' | 'black' | null,
    }));
    points[1] = { count: 1, side: 'white' };
    points[24] = { count: 14, side: 'black' };
    const board = {
      points,
      bar: { white: 0, black: 0 },
      off: { white: 14, black: 1 },
    };
    const s = withRolledDice(1, 6, {
      board,
      aiDifficulty: 'beginner' as const,
    });
    const next = reduce(s, { type: 'MoveChecker', from: 1, to: 'off' }, seededRng(1));
    expect(next.gameResult).not.toBeNull();
    expect(next.stats.beginner.gamesPlayed).toBe(1);
    expect(next.stats.beginner.gamesWon).toBe(1);
    expect(next.stats.beginner.pointsForHuman).toBe(1);
  });
});

describe('Sprint 8 reducer: turnMoves / turnHits tracking', () => {
  it('accumulates turnMoves on each MoveChecker', () => {
    const s = withRolledDice(1, 4);
    const next = reduce(s, { type: 'MoveChecker', from: 24, to: 23 }, seededRng(1));
    expect(next.turnMoves.length).toBe(1);
    expect(next.turnMoves[0]?.from).toBe(24);
    expect(next.turnMoves[0]?.to).toBe(23);
    expect(next.turnHits[0]).toBe(false);
  });

  it('UndoMove pops turnMoves and turnHits', () => {
    let s = withRolledDice(1, 4);
    s = reduce(s, { type: 'MoveChecker', from: 24, to: 23 }, seededRng(1));
    expect(s.turnMoves.length).toBe(1);
    s = reduce(s, { type: 'UndoMove' }, seededRng(1));
    expect(s.turnMoves.length).toBe(0);
    expect(s.turnHits.length).toBe(0);
  });

  it('ResetTurn clears turnMoves and turnHits', () => {
    let s = withRolledDice(1, 4);
    s = reduce(s, { type: 'MoveChecker', from: 24, to: 23 }, seededRng(1));
    s = reduce(s, { type: 'ResetTurn' }, seededRng(1));
    expect(s.turnMoves.length).toBe(0);
  });
});

describe('Cube reducer actions (ADR-0020)', () => {
  function withCubeEnabled(s: ReturnType<typeof initialGameState>) {
    return reduce(s, { type: 'SetSetting', key: 'cubeEnabled', value: true }, seededRng(0));
  }

  it('OfferDouble: rejected when cube is disabled', () => {
    const s = initialGameState();
    const next = reduce(s, { type: 'OfferDouble' }, seededRng(0));
    expect(next).toBe(s);
  });

  it('OfferDouble: rejected after dice are rolled', () => {
    const s = withCubeEnabled(initialGameState());
    const rolled = reduce(s, { type: 'RollDice' }, seededRng(1));
    const next = reduce(rolled, { type: 'OfferDouble' }, seededRng(0));
    expect(next).toBe(rolled);
  });

  it('OfferDouble: sets a pending offer for the active side', () => {
    const s = withCubeEnabled(initialGameState());
    const next = reduce(s, { type: 'OfferDouble' }, seededRng(0));
    expect(next.match.pendingOffer).toEqual({ offeredBy: 'white', proposedValue: 2 });
  });

  it('RollDice: rejected while a double is pending', () => {
    const s = withCubeEnabled(initialGameState());
    const offered = reduce(s, { type: 'OfferDouble' }, seededRng(0));
    const next = reduce(offered, { type: 'RollDice' }, seededRng(1));
    expect(next).toBe(offered);
  });

  it('AcceptDouble: doubles the cube and transfers ownership', () => {
    const s = withCubeEnabled(initialGameState());
    const offered = reduce(s, { type: 'OfferDouble' }, seededRng(0));
    const accepted = reduce(offered, { type: 'AcceptDouble' }, seededRng(0));
    expect(accepted.match.cubeValue).toBe(2);
    expect(accepted.match.cubeOwner).toBe('black');
    expect(accepted.match.pendingOffer).toBeNull();
    // Still white's turn — they roll next.
    expect(accepted.sideToMove).toBe('white');
  });

  it('DropDouble: ends the game; offerer wins 1 × pre-offer cubeValue', () => {
    const s = withCubeEnabled(initialGameState());
    const offered = reduce(s, { type: 'OfferDouble' }, seededRng(0));
    const dropped = reduce(offered, { type: 'DropDouble' }, seededRng(0));
    expect(dropped.gameResult?.winner).toBe('white');
    expect(dropped.match.score.white).toBe(1);
    expect(dropped.moveLog[dropped.moveLog.length - 1]).toBe('(drop)');
  });

  it('NewGame after a target-1 score triggers Crawford', () => {
    let s = withCubeEnabled(initialGameState());
    s = { ...s, match: { ...s.match, score: { white: 6, black: 0 } } };
    const next = reduce(s, { type: 'NewGame' }, seededRng(0));
    expect(next.match.isCrawfordGame).toBe(true);
    expect(next.match.cubeValue).toBe(1);
  });

  it('OfferDouble: rejected during the Crawford game', () => {
    let s = withCubeEnabled(initialGameState());
    s = { ...s, match: { ...s.match, isCrawfordGame: true } };
    const next = reduce(s, { type: 'OfferDouble' }, seededRng(0));
    expect(next).toBe(s);
  });
});
