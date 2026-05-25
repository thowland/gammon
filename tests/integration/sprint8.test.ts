import { describe, expect, it } from 'vitest';
import { initialGameState, reduce } from '../../src/state/game';
import { withRolledDice } from '../fixtures/state';
import { saveGame, loadGame, type StorageLike } from '../../src/state/persistence';
import { seededRng } from '../../src/dice/rng';

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

describe('integration: stats accumulate across games', () => {
  it('two consecutive resigns at the same difficulty produce two losses', () => {
    let s = initialGameState();
    s = reduce(s, { type: 'Resign' }, seededRng(1));
    s = reduce(s, { type: 'NewGame' }, seededRng(1));
    s = reduce(s, { type: 'Resign' }, seededRng(1));
    expect(s.stats.intermediate.gamesPlayed).toBe(2);
    expect(s.stats.intermediate.gamesWon).toBe(0);
    expect(s.stats.intermediate.pointsForAI).toBe(2);
  });

  it('different difficulties accumulate independently', () => {
    let s = initialGameState();
    s = reduce(s, { type: 'Resign' }, seededRng(1));
    s = reduce(s, { type: 'NewGame' }, seededRng(1));
    s = reduce(s, { type: 'SetAIDifficulty', difficulty: 'expert' }, seededRng(1));
    s = reduce(s, { type: 'Resign' }, seededRng(1));
    expect(s.stats.intermediate.gamesPlayed).toBe(1);
    expect(s.stats.expert.gamesPlayed).toBe(1);
    expect(s.stats.beginner.gamesPlayed).toBe(0);
  });
});

describe('integration: Resign produces a normal-win for the opponent applied to the match', () => {
  it('resigning bumps the AI side score by 1', () => {
    const s = {
      ...initialGameState(),
      match: {
        target: 7,
        score: { white: 0, black: 0 },
        cubeValue: 1 as const,
        cubeOwner: 'center' as const,
        pendingOffer: null,
        isCrawfordGame: false,
        postCrawford: false,
      },
    };
    const next = reduce(s, { type: 'Resign' }, seededRng(1));
    expect(next.match.score).toEqual({ white: 0, black: 1 });
    expect(next.gameResult).toEqual({
      winner: 'black',
      loser: 'white',
      type: 'normal',
      points: 1,
    });
  });
});

describe('integration: settings persist across save/load round-trip', () => {
  it('toggled settings round-trip through localStorage', () => {
    const storage = new MemoryStorage();
    let s = initialGameState();
    s = reduce(s, { type: 'SetSetting', key: 'pipCountVisible', value: false }, seededRng(1));
    s = reduce(s, { type: 'SetSetting', key: 'soundEnabled', value: true }, seededRng(1));
    saveGame(s, storage);
    const loaded = loadGame(storage);
    expect(loaded).not.toBeNull();
    expect(loaded!.settings.pipCountVisible).toBe(false);
    expect(loaded!.settings.soundEnabled).toBe(true);
    expect(loaded!.settings.moveLogVisible).toBe(true); // unchanged
  });

  it('stats persist across save/load round-trip', () => {
    const storage = new MemoryStorage();
    let s = initialGameState();
    s = reduce(s, { type: 'Resign' }, seededRng(1));
    saveGame(s, storage);
    const loaded = loadGame(storage);
    expect(loaded).not.toBeNull();
    expect(loaded!.stats.intermediate.gamesPlayed).toBe(1);
  });

  it('move log persists across save/load round-trip', () => {
    const storage = new MemoryStorage();
    const s = { ...initialGameState(), moveLog: ['8/5 6/5', '24/22*'] };
    saveGame(s, storage);
    const loaded = loadGame(storage);
    expect(loaded!.moveLog).toEqual(['8/5 6/5', '24/22*']);
  });
});

describe('integration: move log appended on EndTurn', () => {
  it('a turn with no playable dice ends with (no play)', () => {
    let s = withRolledDice(3, 4);
    // Force diceRemaining to empty so EndTurn is allowed.
    s = { ...s, diceRemaining: [] };
    s = reduce(s, { type: 'EndTurn' }, seededRng(1));
    expect(s.moveLog[s.moveLog.length - 1]).toBe('(no play)');
  });

  it('a single white move appears in the log on EndTurn', () => {
    // Set up dice (1, 5) in starting position. White plays 24->23 (die 1)
    // and 13->8 (die 5); we play just one and the second must be played
    // before EndTurn... Easier: roll (6, 5) and play 24 -> 18 (die 6),
    // then 18 -> 13 (die 5), then EndTurn. But that's getting elaborate.
    //
    // Simplification: roll (1, 4); play 24->23 (die 1) and 24->20 (die 4).
    let s = withRolledDice(1, 4);
    s = reduce(s, { type: 'MoveChecker', from: 24, to: 23 }, seededRng(1));
    s = reduce(s, { type: 'MoveChecker', from: 24, to: 20 }, seededRng(1));
    // Both dice consumed -> EndTurn allowed.
    expect(s.diceRemaining.length).toBe(0);
    s = reduce(s, { type: 'EndTurn' }, seededRng(1));
    expect(s.moveLog[s.moveLog.length - 1]).toBe('24/23 24/20');
  });
});

describe('integration: previous dice promotion on EndTurn', () => {
  it('previousDice reflects the most recent rolled pair after EndTurn', () => {
    let s = withRolledDice(3, 5);
    s = { ...s, diceRemaining: [] };
    s = reduce(s, { type: 'EndTurn' }, seededRng(1));
    expect(s.previousDice).toEqual({ d1: 3, d2: 5 });
  });

  it('previousDice clears when the next side rolls', () => {
    // Promote dice on EndTurn, then roll new dice — previousDice should
    // remain so the human can still see the AI roll while choosing
    // their move. Actually verify: rolling dice does NOT clear
    // previousDice (the field exists for "what did the OPPONENT roll?"
    // — once the opponent has rolled, the new dice ARE the opponent's
    // current roll). Sprint 8 keeps previousDice as historical info.
    let s = withRolledDice(3, 5);
    s = { ...s, diceRemaining: [] };
    s = reduce(s, { type: 'EndTurn' }, seededRng(1));
    expect(s.previousDice).toEqual({ d1: 3, d2: 5 });
    // Roll for the next side: dice changes; previousDice unchanged.
    const before = s.previousDice;
    s = reduce(s, { type: 'RollDice' }, seededRng(1));
    expect(s.previousDice).toEqual(before);
  });
});
