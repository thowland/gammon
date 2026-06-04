/**
 * Persist `GameState` to a `Storage`-like backend (browser localStorage in
 * production; in-memory fakes in tests).
 *
 * Architectural notes (CLAUDE.md #1, #6):
 *   - This module is the **only** file in `src/state/` that bridges to a
 *     storage backend. To keep the rest of `state/` testably pure, the
 *     storage backend is injected via a `Storage`-like interface; the
 *     production wiring (in `src/ui/GameProvider.tsx`) passes
 *     `globalThis.localStorage`. The module itself does not reference
 *     `localStorage` directly — that keeps the ESLint
 *     `no-restricted-globals` rule on `state/**` happy.
 *   - Schema-versioned. On load, mismatched schema -> return null so the
 *     caller starts a fresh game.
 *
 * Pure-from-the-DOM perspective: this module imports nothing from React
 * or the DOM and reads no globals. It only talks to the storage handle
 * the caller hands it.
 */

import { SCHEMA_VERSION, type GameState } from './game';
import { isSettings } from './settings';
import { isStats } from './stats';

/** Storage key used by the default persistence wrapper. */
export const STORAGE_KEY = 'gammon:gameState';

/**
 * Subset of the `Storage` interface (`localStorage`/`sessionStorage`)
 * we actually use. Defined locally so we don't pull DOM lib types into
 * the pure module unnecessarily.
 */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Save the current `GameState` to the supplied storage handle. */
export function saveGame(state: GameState, storage: StorageLike, key: string = STORAGE_KEY): void {
  // The state is a plain JSON-friendly tree; no Dates, Maps, or Sets to
  // worry about.
  storage.setItem(key, JSON.stringify(state));
}

/**
 * Load a previously saved `GameState`.
 *
 * Returns `null` when:
 *   - nothing is saved under the key,
 *   - the saved blob is not valid JSON,
 *   - the schema version doesn't match {@link SCHEMA_VERSION}.
 */
export function loadGame(storage: StorageLike, key: string = STORAGE_KEY): GameState | null {
  const raw = storage.getItem(key);
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isPlainGameStateShape(parsed)) return null;
  if (parsed.schemaVersion !== SCHEMA_VERSION) return null;
  return parsed;
}

/** Delete any persisted state for the given key. */
export function clearSavedGame(storage: StorageLike, key: string = STORAGE_KEY): void {
  storage.removeItem(key);
}

/**
 * Lightweight structural check.
 *
 * We don't validate every nested invariant — the schema version is the
 * primary compatibility gate — but we do reject obviously-malformed
 * blobs so JSON.parse outputs from a different app on the same origin
 * don't crash the reducer.
 */
function isPlainGameStateShape(v: unknown): v is GameState {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  if (typeof o.schemaVersion !== 'number') return false;
  if (typeof o.board !== 'object' || o.board === null) return false;
  if (o.sideToMove !== 'white' && o.sideToMove !== 'black') return false;
  if (!('dice' in o)) return false;
  if (!('selection' in o)) return false;
  // Sprint 4 (schema v2) added `lastTurnDanced`. Older v1 saves are
  // already filtered out by the schema-version check in `loadGame`,
  // but this keeps the shape gate honest.
  if (!('lastTurnDanced' in o)) return false;
  // Sprint 5 (schema v3) adds `gameResult`. Same reasoning.
  if (!('gameResult' in o)) return false;
  // Sprint 6 (schema v4) adds `humanSide`, `aiDifficulty`,
  // `diceRemaining`, `turnSnapshots`.
  if (o.humanSide !== 'white' && o.humanSide !== 'black') return false;
  if (
    o.aiDifficulty !== 'beginner' &&
    o.aiDifficulty !== 'intermediate' &&
    o.aiDifficulty !== 'expert' &&
    o.aiDifficulty !== 'expert-plus'
  ) {
    return false;
  }
  if (!Array.isArray(o.diceRemaining)) return false;
  if (!Array.isArray(o.turnSnapshots)) return false;
  // Sprint 7 (schema v5) adds `match: MatchState`. Older v4 saves are
  // already filtered by the schema-version check, but keep the shape
  // gate honest.
  if (typeof o.match !== 'object' || o.match === null) return false;
  const m = o.match as Record<string, unknown>;
  if (typeof m.target !== 'number' || !Number.isFinite(m.target) || m.target < 1) return false;
  // Schema v7 (ADR-0020) widens cubeValue to 1/2/4/.../64.
  if (
    m.cubeValue !== 1 &&
    m.cubeValue !== 2 &&
    m.cubeValue !== 4 &&
    m.cubeValue !== 8 &&
    m.cubeValue !== 16 &&
    m.cubeValue !== 32 &&
    m.cubeValue !== 64
  ) {
    return false;
  }
  if (m.cubeOwner !== 'center' && m.cubeOwner !== 'white' && m.cubeOwner !== 'black') return false;
  if (m.pendingOffer !== null && (typeof m.pendingOffer !== 'object' || m.pendingOffer === null))
    return false;
  if (typeof m.isCrawfordGame !== 'boolean') return false;
  if (typeof m.postCrawford !== 'boolean') return false;
  if (typeof m.score !== 'object' || m.score === null) return false;
  const sc = m.score as Record<string, unknown>;
  if (typeof sc.white !== 'number' || typeof sc.black !== 'number') return false;
  // Sprint 8 (schema v6) adds `settings`, `stats`, `moveLog`,
  // `previousDice`, `turnMoves`, `turnHits`. v5 saves are filtered
  // by the schema-version check; the shape gate keeps the runtime
  // honest.
  if (!isSettings(o.settings)) return false;
  if (!isStats(o.stats)) return false;
  if (!Array.isArray(o.moveLog)) return false;
  if (!Array.isArray(o.turnMoves)) return false;
  if (!Array.isArray(o.turnHits)) return false;
  if (!('previousDice' in o)) return false;
  return true;
}
