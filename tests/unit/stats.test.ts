import { describe, expect, it } from 'vitest';
import { applyGameResultToStats, emptyStats, isStats, type Stats } from '../../src/state/stats';
import type { GameResult } from '../../src/rules/win';

describe('stats: emptyStats', () => {
  it('all difficulties start at zero', () => {
    const s = emptyStats();
    for (const id of ['beginner', 'intermediate', 'expert'] as const) {
      expect(s[id]).toEqual({
        gamesPlayed: 0,
        gamesWon: 0,
        pointsForHuman: 0,
        pointsForAI: 0,
      });
    }
  });
});

describe('stats: applyGameResultToStats — human wins', () => {
  it('records games played, won, points for human', () => {
    const result: GameResult = {
      winner: 'white',
      loser: 'black',
      type: 'gammon',
      points: 2,
    };
    const next = applyGameResultToStats(emptyStats(), result, 'white', 'beginner');
    expect(next.beginner).toEqual({
      gamesPlayed: 1,
      gamesWon: 1,
      pointsForHuman: 2,
      pointsForAI: 0,
    });
    // Other buckets untouched.
    expect(next.intermediate.gamesPlayed).toBe(0);
    expect(next.expert.gamesPlayed).toBe(0);
  });

  it('accumulates across multiple wins', () => {
    let stats: Stats = emptyStats();
    const r: GameResult = { winner: 'white', loser: 'black', type: 'normal', points: 1 };
    stats = applyGameResultToStats(stats, r, 'white', 'expert');
    stats = applyGameResultToStats(stats, r, 'white', 'expert');
    stats = applyGameResultToStats(stats, r, 'white', 'expert');
    expect(stats.expert).toEqual({
      gamesPlayed: 3,
      gamesWon: 3,
      pointsForHuman: 3,
      pointsForAI: 0,
    });
  });
});

describe('stats: applyGameResultToStats — AI wins', () => {
  it('records games played, no win, points for AI', () => {
    const result: GameResult = {
      winner: 'black',
      loser: 'white',
      type: 'backgammon',
      points: 3,
    };
    const next = applyGameResultToStats(emptyStats(), result, 'white', 'intermediate');
    expect(next.intermediate).toEqual({
      gamesPlayed: 1,
      gamesWon: 0,
      pointsForHuman: 0,
      pointsForAI: 3,
    });
  });
});

describe('stats: applyGameResultToStats — humanSide is black', () => {
  it('treats black as the human when humanSide=black', () => {
    const result: GameResult = {
      winner: 'black',
      loser: 'white',
      type: 'normal',
      points: 1,
    };
    const next = applyGameResultToStats(emptyStats(), result, 'black', 'beginner');
    expect(next.beginner.gamesWon).toBe(1);
    expect(next.beginner.pointsForHuman).toBe(1);
    expect(next.beginner.pointsForAI).toBe(0);
  });
});

describe('stats: isStats shape gate', () => {
  it('accepts a fresh empty stats object', () => {
    expect(isStats(emptyStats())).toBe(true);
  });

  it('rejects null / non-object', () => {
    expect(isStats(null)).toBe(false);
    expect(isStats(undefined)).toBe(false);
    expect(isStats(42)).toBe(false);
  });

  it('rejects missing difficulty bucket', () => {
    const partial = { ...emptyStats() } as unknown as Record<string, unknown>;
    delete partial.expert;
    expect(isStats(partial)).toBe(false);
  });

  it('rejects non-numeric counters', () => {
    const bad = {
      ...emptyStats(),
      beginner: { gamesPlayed: 'oops', gamesWon: 0, pointsForHuman: 0, pointsForAI: 0 },
    };
    expect(isStats(bad)).toBe(false);
  });
});
