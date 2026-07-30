# ADR-0027 — Persistence migrations

- Status: Accepted
- Date: 2026-07-29

## Context

Persistence is a single schema-versioned `localStorage` blob (CLAUDE.md
invariant 6). Until now, `loadGame` discarded any save whose
`schemaVersion` didn't exactly match the current `SCHEMA_VERSION` and
started a fresh game.

That was fine while the app was pre-release and only the author held
saves: every schema bump (v1 → v8 so far) just threw the old state away.
Once the app ships to real players, though, a routine update that bumps
the schema would silently wipe every player's in-progress match on their
next visit — a poor first impression for an app whose whole persistence
story is "your match is saved between sessions."

We need a way to carry a save forward across a schema bump when the
delta is mechanical (a new field with a sensible default, a renamed key,
a widened value), while still failing safely when it isn't.

## Decision

Introduce a forward-migration chain in `state/persistence.ts`:

- `MIGRATIONS: Record<number, Migration>` maps a _source_ schema version
  `N` to a function that upgrades a blob from `N` to `N + 1`.
- `loadGame` parses the blob, then `migrateToCurrent` walks the chain one
  step at a time from the saved version up to `SCHEMA_VERSION`.
- A **gap** in the chain (no entry for some intermediate version) or a
  **newer** future version returns `null` → discard → fresh game. This is
  the exact previous behaviour, now scoped to only the versions we
  haven't taught the app to migrate.
- After migration, the result still passes through the existing
  `isPlainGameStateShape` gate and a final `schemaVersion === current`
  check. A migration that produces a structurally-invalid blob therefore
  **fails closed** (discard) rather than handing a corrupt state to the
  reducer.

The first real entry is **v7 → v8** (the ADR-0026 speed-play bump): it
adds `Settings.speedPlayEnabled: true` and carries everything else over
untouched. Older versions (v1–v6) intentionally have no migration entry
— those saves predate any real userbase, so discarding them is fine.

### Alternatives considered

- **Keep discard-on-mismatch.** Simplest, but wipes real users' matches
  on every future update. Rejected now that release is the goal.
- **Validate every nested invariant on load and repair in place.** Much
  more code and easy to get subtly wrong; the shape gate + per-step
  migrations already give us fail-closed safety without it.
- **Store each field under its own key with independent versions.**
  Over-engineered for a single-player game with one save blob.

## Consequences

- Every future `SCHEMA_VERSION` bump should ship with a matching
  `MIGRATIONS[N]` entry to preserve players' saves. This is now the
  documented expectation in the module and in `docs/extending.md`'s
  schema-bump how-to (keep them in sync).
- Migrations own only their shape _delta_; correctness of the whole is
  still enforced by `isPlainGameStateShape`, so a buggy migration
  degrades to "start fresh," never to "load garbage."
- A defensive step-count guard (`> 128`) prevents an infinite loop if a
  future migration ever fails to advance the version.
- Tests cover: a v7 save migrating forward (and preserving unrelated
  fields), a version with no migration path being discarded, a newer
  future version being discarded, a non-integer version, and a v7 save
  that migrates but still fails the shape gate.
