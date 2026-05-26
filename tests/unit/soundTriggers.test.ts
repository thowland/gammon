/**
 * Pure trigger-logic tests for ADR-0022 sound effects.
 *
 * `computeSoundsToPlay(prev, next)` is a pure function, so we can pin
 * its behaviour without any audio infrastructure. We construct prev/next
 * pairs via small helpers and assert on the returned `SoundId` list.
 */

import { describe, expect, it } from 'vitest';
import { computeSoundsToPlay } from '../../src/audio/triggers';
import { DICE_ROLL_VARIANTS, type SoundId } from '../../src/audio/sounds';
import { initialGameState, type GameState } from '../../src/state/game';
import type { Dice } from '../../src/dice/dice';
import type { SingleMove } from '../../src/rules/moves';
import type { GameResult } from '../../src/rules/win';

/** Deterministic picker: always returns the first variant. */
const pickFirst = (variants: ReadonlyArray<SoundId>): SoundId => variants[0]!;

function withDice(s: GameState, d: Dice | null): GameState {
  return { ...s, dice: d };
}

function withMove(s: GameState, move: SingleMove, hit: boolean): GameState {
  return {
    ...s,
    turnMoves: [...s.turnMoves, move],
    turnHits: [...s.turnHits, hit],
  };
}

function withGameResult(s: GameState, result: GameResult): GameState {
  return { ...s, gameResult: result };
}

describe('computeSoundsToPlay: dice roll', () => {
  it('fires a dice-roll variant when dice transition null → set', () => {
    const prev = initialGameState();
    const next = withDice(prev, { d1: 3, d2: 5 });
    expect(computeSoundsToPlay({ prev, next }, pickFirst)).toEqual(['dice-roll-1']);
  });

  it('picks from the variant pool via the injected picker', () => {
    const prev = initialGameState();
    const next = withDice(prev, { d1: 3, d2: 5 });
    const pickThird = (variants: ReadonlyArray<SoundId>): SoundId => variants[2]!;
    expect(computeSoundsToPlay({ prev, next }, pickThird)).toEqual(['dice-roll-3']);
  });

  it('does not fire when dice were already set', () => {
    const prev = withDice(initialGameState(), { d1: 1, d2: 2 });
    const next = withDice(prev, { d1: 1, d2: 2 });
    expect(computeSoundsToPlay({ prev, next }, pickFirst)).toEqual([]);
  });

  it('every dice variant appears in the catalogue', () => {
    // Defensive: a typo in the variant list shouldn't silently make
    // some clips unreachable.
    expect(DICE_ROLL_VARIANTS.length).toBe(5);
    for (const id of DICE_ROLL_VARIANTS) {
      expect(id.startsWith('dice-roll-')).toBe(true);
    }
  });
});

describe('computeSoundsToPlay: checker moves', () => {
  it('fires checker-move on a simple move', () => {
    const prev = initialGameState();
    const next = withMove(prev, { from: 24, to: 23, die: 1 }, false);
    expect(computeSoundsToPlay({ prev, next }, pickFirst)).toEqual(['checker-move']);
  });

  it('fires checker-move + hit when a blot is hit', () => {
    const prev = initialGameState();
    const next = withMove(prev, { from: 24, to: 23, die: 1 }, true);
    expect(computeSoundsToPlay({ prev, next }, pickFirst)).toEqual(['checker-move', 'hit']);
  });

  it('fires checker-move + bear-off when moving to off', () => {
    const prev = initialGameState();
    const next = withMove(prev, { from: 6, to: 'off', die: 6 }, false);
    expect(computeSoundsToPlay({ prev, next }, pickFirst)).toEqual(['checker-move', 'bear-off']);
  });
});

describe('computeSoundsToPlay: dance', () => {
  it('fires dance (and nothing else) when the human side dances', () => {
    const prev = initialGameState();
    // Dance: dice rolled (now in previousDice), lastTurnDanced flipped
    // to the human side, no move happened.
    const next: GameState = {
      ...prev,
      lastTurnDanced: prev.humanSide,
      previousDice: { d1: 1, d2: 1 },
    };
    expect(computeSoundsToPlay({ prev, next }, pickFirst)).toEqual(['dance']);
  });

  it('does NOT fire dance when the AI side dances', () => {
    const prev = initialGameState();
    const aiSide = prev.humanSide === 'white' ? 'black' : 'white';
    const next: GameState = { ...prev, lastTurnDanced: aiSide };
    expect(computeSoundsToPlay({ prev, next }, pickFirst)).toEqual([]);
  });
});

describe('computeSoundsToPlay: game end', () => {
  function ended(
    s: GameState,
    type: 'normal' | 'gammon' | 'backgammon',
    winner: 'white' | 'black'
  ): GameState {
    return withGameResult(s, {
      winner,
      loser: winner === 'white' ? 'black' : 'white',
      type,
      points: type === 'normal' ? 1 : type === 'gammon' ? 2 : 3,
    });
  }

  it('plays win on a normal win for the human', () => {
    const prev = initialGameState();
    const next = ended(prev, 'normal', prev.humanSide);
    expect(computeSoundsToPlay({ prev, next }, pickFirst)).toContain('win');
  });

  it('plays gammon on a gammon for the human', () => {
    const prev = initialGameState();
    const next = ended(prev, 'gammon', prev.humanSide);
    expect(computeSoundsToPlay({ prev, next }, pickFirst)).toContain('gammon');
  });

  it('plays backgammon on a backgammon for the human', () => {
    const prev = initialGameState();
    const next = ended(prev, 'backgammon', prev.humanSide);
    expect(computeSoundsToPlay({ prev, next }, pickFirst)).toContain('backgammon');
  });

  it('plays loss when the human loses', () => {
    const prev = initialGameState();
    const aiSide = prev.humanSide === 'white' ? 'black' : 'white';
    const next = ended(prev, 'normal', aiSide);
    expect(computeSoundsToPlay({ prev, next }, pickFirst)).toContain('loss');
  });

  it('plays match-won when the human reaches the target', () => {
    const prev = initialGameState();
    const next: GameState = {
      ...prev,
      gameResult: {
        winner: prev.humanSide,
        loser: prev.humanSide === 'white' ? 'black' : 'white',
        type: 'gammon',
        points: 2,
      },
      match: { ...prev.match, score: { white: 7, black: 0 } },
    };
    const result = computeSoundsToPlay({ prev, next }, pickFirst);
    expect(result).toContain('match-won');
    // match-won supersedes gammon when both apply.
    expect(result).not.toContain('gammon');
  });

  it('does not play match-won when the AI reaches the target', () => {
    const prev = initialGameState();
    const aiSide = prev.humanSide === 'white' ? 'black' : 'white';
    const next: GameState = {
      ...prev,
      gameResult: { winner: aiSide, loser: prev.humanSide, type: 'gammon', points: 2 },
      match: { ...prev.match, score: { white: 0, black: 7 } },
    };
    expect(computeSoundsToPlay({ prev, next }, pickFirst)).toContain('loss');
  });
});

describe('computeSoundsToPlay: cube events', () => {
  it('plays cube-offer when a pending offer appears', () => {
    const prev = initialGameState();
    const next: GameState = {
      ...prev,
      match: {
        ...prev.match,
        pendingOffer: { offeredBy: 'white' as const, proposedValue: 2 as const },
      },
    };
    expect(computeSoundsToPlay({ prev, next }, pickFirst)).toEqual(['cube-offer']);
  });

  it('plays cube-take when an offer is accepted (cubeValue doubles, pendingOffer clears)', () => {
    const prev: GameState = {
      ...initialGameState(),
      match: {
        ...initialGameState().match,
        pendingOffer: { offeredBy: 'white' as const, proposedValue: 2 as const },
      },
    };
    const next: GameState = {
      ...prev,
      match: { ...prev.match, pendingOffer: null, cubeValue: 2, cubeOwner: 'black' },
    };
    expect(computeSoundsToPlay({ prev, next }, pickFirst)).toEqual(['cube-take']);
  });

  it('plays cube-drop when a pending offer is rejected and the game ends', () => {
    const prev: GameState = {
      ...initialGameState(),
      match: {
        ...initialGameState().match,
        pendingOffer: { offeredBy: 'white' as const, proposedValue: 2 as const },
      },
    };
    const next: GameState = {
      ...prev,
      gameResult: { winner: 'white', loser: 'black', type: 'normal', points: 1 },
      match: { ...prev.match, pendingOffer: null, score: { white: 1, black: 0 } },
    };
    const result = computeSoundsToPlay({ prev, next }, pickFirst);
    expect(result).toEqual(['cube-drop']);
    // cube-drop suppresses win/loss.
    expect(result).not.toContain('win');
    expect(result).not.toContain('loss');
  });
});

describe('computeSoundsToPlay: illegal-move signal', () => {
  it('returns illegal-move and nothing else when the flag is set', () => {
    const prev = initialGameState();
    // State is unchanged on illegal attempt — prev === next.
    expect(computeSoundsToPlay({ prev, next: prev, illegalAttempt: true }, pickFirst)).toEqual([
      'illegal-move',
    ]);
  });

  it('illegal-move suppresses dice-roll on the same call (defensive)', () => {
    const prev = initialGameState();
    const next = withDice(prev, { d1: 3, d2: 5 });
    // In practice prev === next during an illegal attempt, but the
    // function still short-circuits on the flag.
    expect(computeSoundsToPlay({ prev, next, illegalAttempt: true }, pickFirst)).toEqual([
      'illegal-move',
    ]);
  });
});

describe('computeSoundsToPlay: combined transitions', () => {
  it('a hitting move that ends the game plays click + hit + final', () => {
    const prev = initialGameState();
    const aiSide = prev.humanSide === 'white' ? 'black' : 'white';
    void aiSide;
    const next: GameState = {
      ...prev,
      turnMoves: [{ from: 24, to: 23, die: 1 }],
      turnHits: [true],
      gameResult: {
        winner: prev.humanSide,
        loser: prev.humanSide === 'white' ? 'black' : 'white',
        type: 'normal',
        points: 1,
      },
    };
    expect(computeSoundsToPlay({ prev, next }, pickFirst)).toEqual(['checker-move', 'hit', 'win']);
  });

  it('a bear-off that wins the match plays click + bear-off + match-won', () => {
    const prev = initialGameState();
    const next: GameState = {
      ...prev,
      turnMoves: [{ from: 6, to: 'off', die: 6 }],
      turnHits: [false],
      gameResult: {
        winner: prev.humanSide,
        loser: prev.humanSide === 'white' ? 'black' : 'white',
        type: 'gammon',
        points: 2,
      },
      match: { ...prev.match, score: { white: 7, black: 0 } },
    };
    expect(computeSoundsToPlay({ prev, next }, pickFirst)).toEqual([
      'checker-move',
      'bear-off',
      'match-won',
    ]);
  });
});
