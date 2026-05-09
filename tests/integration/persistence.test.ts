import { beforeEach, describe, expect, it } from 'vitest';
import {
  STORAGE_KEY,
  type StorageLike,
  clearSavedGame,
  loadGame,
  saveGame,
} from '../../src/state/persistence';
import { SCHEMA_VERSION, initialGameState, reduce } from '../../src/state/game';
import { seededRng } from '../../src/dice/rng';

class FakeStorage implements StorageLike {
  private data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  raw(): Map<string, string> {
    return this.data;
  }
}

describe('state/persistence: save / load round-trip', () => {
  let storage: FakeStorage;
  beforeEach(() => {
    storage = new FakeStorage();
  });

  it('returns null when nothing is saved', () => {
    expect(loadGame(storage)).toBeNull();
  });

  it('saves and loads the initial state verbatim', () => {
    const s = initialGameState();
    saveGame(s, storage);
    expect(loadGame(storage)).toEqual(s);
  });

  it('round-trips a state that has been mutated by the reducer', () => {
    const rng = seededRng(7);
    let s = initialGameState();
    s = reduce(s, { type: 'RollDice' }, rng);
    // Pin dice to a value that makes 24->23 legal so this test is
    // independent of the RNG schedule.
    s = { ...s, dice: { d1: 1, d2: 4 } };
    s = reduce(s, { type: 'MoveChecker', from: 24, to: 23 }, rng);
    saveGame(s, storage);
    expect(loadGame(storage)).toEqual(s);
  });

  it('honours a custom storage key', () => {
    const s = initialGameState();
    saveGame(s, storage, 'gammon:other');
    expect(loadGame(storage)).toBeNull();
    expect(loadGame(storage, 'gammon:other')).toEqual(s);
  });

  it('returns null when the saved blob has a wrong schemaVersion', () => {
    const stale = {
      ...initialGameState(),
      schemaVersion: SCHEMA_VERSION + 1,
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(stale));
    expect(loadGame(storage)).toBeNull();
  });

  it('returns null when the saved blob is malformed JSON', () => {
    storage.setItem(STORAGE_KEY, '{not json');
    expect(loadGame(storage)).toBeNull();
  });

  it('returns null when the saved blob is the wrong shape', () => {
    storage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: 1, foo: 1 }));
    expect(loadGame(storage)).toBeNull();
  });

  it('returns null on null/array/non-object payloads', () => {
    storage.setItem(STORAGE_KEY, 'null');
    expect(loadGame(storage)).toBeNull();
    storage.setItem(STORAGE_KEY, '[]');
    expect(loadGame(storage)).toBeNull();
    storage.setItem(STORAGE_KEY, '"a string"');
    expect(loadGame(storage)).toBeNull();
  });

  it('clearSavedGame deletes the entry', () => {
    saveGame(initialGameState(), storage);
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();
    clearSavedGame(storage);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });
});
