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
import { withRolledDice } from '../fixtures/state';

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
    let s = withRolledDice(1, 4);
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

  it('returns null on a Sprint 6 v4 blob with an invalid humanSide', () => {
    const bad = {
      ...initialGameState(),
      humanSide: 'red',
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(bad));
    expect(loadGame(storage)).toBeNull();
  });

  it('returns null on a Sprint 6 v4 blob with an invalid aiDifficulty', () => {
    const bad = {
      ...initialGameState(),
      aiDifficulty: 'godlike',
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(bad));
    expect(loadGame(storage)).toBeNull();
  });

  it('returns null on a Sprint 6 v4 blob with non-array diceRemaining', () => {
    const bad = {
      ...initialGameState(),
      diceRemaining: 'not an array',
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(bad));
    expect(loadGame(storage)).toBeNull();
  });

  it('returns null on a Sprint 6 v4 blob with non-array turnSnapshots', () => {
    const bad = {
      ...initialGameState(),
      turnSnapshots: 'not an array',
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(bad));
    expect(loadGame(storage)).toBeNull();
  });
});

describe('state/persistence: schema migration (ADR-0027)', () => {
  let storage: FakeStorage;
  beforeEach(() => {
    storage = new FakeStorage();
  });

  it('migrates a v7 save forward (adds speedPlayEnabled) instead of discarding it', () => {
    // A v7 blob is a current state minus `Settings.speedPlayEnabled`,
    // tagged with the older version.
    const current = initialGameState();
    const { speedPlayEnabled: _omit, ...v7Settings } = current.settings;
    const v7blob = { ...current, schemaVersion: 7, settings: v7Settings };
    storage.setItem(STORAGE_KEY, JSON.stringify(v7blob));

    const loaded = loadGame(storage);
    expect(loaded).not.toBeNull();
    expect(loaded!.schemaVersion).toBe(SCHEMA_VERSION);
    // Migration defaults the new field to `true` to match a fresh
    // install; everything else round-trips unchanged.
    expect(loaded!.settings.speedPlayEnabled).toBe(true);
    expect(loaded).toEqual(current);
  });

  it('preserves the rest of a v7 save through migration', () => {
    const current = initialGameState();
    const { speedPlayEnabled: _omit, ...v7Settings } = current.settings;
    const v7blob = {
      ...current,
      schemaVersion: 7,
      humanSide: 'black' as const,
      aiDifficulty: 'expert' as const,
      settings: { ...v7Settings, soundEnabled: true, theme: 'dark' as const },
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(v7blob));

    const loaded = loadGame(storage);
    expect(loaded).not.toBeNull();
    expect(loaded!.humanSide).toBe('black');
    expect(loaded!.aiDifficulty).toBe('expert');
    expect(loaded!.settings.soundEnabled).toBe(true);
    expect(loaded!.settings.theme).toBe('dark');
    expect(loaded!.settings.speedPlayEnabled).toBe(true);
  });

  it('discards a save whose version has no migration path', () => {
    // v6 has no MIGRATIONS entry, so there is no chain up to the current
    // version — discarded, same as before migrations existed.
    const orphan = { ...initialGameState(), schemaVersion: 6 };
    storage.setItem(STORAGE_KEY, JSON.stringify(orphan));
    expect(loadGame(storage)).toBeNull();
  });

  it('discards a newer future save (cannot downgrade)', () => {
    const future = { ...initialGameState(), schemaVersion: SCHEMA_VERSION + 1 };
    storage.setItem(STORAGE_KEY, JSON.stringify(future));
    expect(loadGame(storage)).toBeNull();
  });

  it('discards a save with a non-integer schemaVersion', () => {
    const bad = { ...initialGameState(), schemaVersion: 7.5 };
    storage.setItem(STORAGE_KEY, JSON.stringify(bad));
    expect(loadGame(storage)).toBeNull();
  });

  it('discards a v7 save that migrates to a structurally-invalid state', () => {
    // Migration runs, but the underlying blob is still malformed (bad
    // humanSide), so the post-migration shape gate rejects it.
    const current = initialGameState();
    const { speedPlayEnabled: _omit, ...v7Settings } = current.settings;
    const v7blob = {
      ...current,
      schemaVersion: 7,
      humanSide: 'red',
      settings: v7Settings,
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(v7blob));
    expect(loadGame(storage)).toBeNull();
  });
});
