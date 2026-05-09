# ADR-0005: Turn-play search — algorithm, ordering filters, dedup, and dance signalling

- **Date:** 2026-05-09
- **Status:** Accepted
- **Sprint:** 4 (Hitting, dance, full-turn legality)

## Context

Sprint 4 introduces three rules-engine primitives:

1. **Hit semantics** in `applySingleMove`: landing a checker on a point
   holding a single opposing checker (a blot) sends that checker to the
   bar.
2. **Dance detection** in `isDanced`: when a side has any checker on
   the bar AND no rolled die enters the home board, the turn is
   forfeit.
3. **Full turn-play search** in `legalTurnPlays`: enumerate all legal
   sequences of dice usage for a `(board, side, dice)` triple, with
   the must-use-max-dice and forced-higher-die rules applied at the
   _turn_ level.

Several non-trivial calls had to be made.

## Decisions

### 1. Recursive depth-first search with a flat-list of leaves

`legalTurnPlays` calls `search(board, side, remaining, movesSoFar,
diceUsedSoFar, out)` recursively. At each node we:

1. Push the current `(movesSoFar, board, diceUsedSoFar)` onto `out` as
   a candidate leaf — even length-0 nodes. Recording every node lets
   the post-filter handle "no extension possible from here" cleanly:
   if no extension is found, the node remains as the leaf. If an
   extension is found, longer descendants will outvote it under the
   max-dice filter.
2. Call `legalMoves(board, side, remaining)` (the Sprint 3 generator)
   for the per-die candidates.
3. For each candidate, remove the consumed die from `remaining` (using
   `indexOf` — handles doubles' multi-copy `[5,5,5,5]` correctly) and
   recurse.

**Alternatives considered:**

- _Iterative BFS over dice orderings._ Each ordering recursed
  independently, then unioned. Cleaner to reason about for non-
  doubles; awkward for doubles where there's only one ordering but
  four uses. The recursive approach handles both uniformly.
- _A specialised "if doubles, search 4-deep" branch._ Rejected — would
  duplicate the search logic and risk drift.

### 2. Dedup by resulting board, keep the play with the most dice used

Different orderings of the same dice can reach the same board (very
common with doubles, also common with mixed dice on open positions).
We deduplicate by a stable string key over points/bar/off (canonical
ordering, so `'-|-|-|...|w2|...|bw0bb0|ow0ob0'`). Two boards with the
same checker layout map to the same key.

For each key, we keep the play with the longer `diceUsed.length`, so
the post-filter sees the best representative. The Show Moves overlay
(Sprint 8) needs distinct end positions, not paths — `distinctLegal-
EndPositions` returns one entry per key. The AI (Sprint 6) can call
`legalTurnPlays` and is fine with one path per resulting position
since position is what gets evaluated.

**Alternative considered:** keeping all paths and letting consumers
deduplicate. Rejected because the search is the only place that knows
which path is "shortest meaningful" for a given position; pushing that
to consumers would put the same logic in two places.

### 3. Apply max-dice and higher-die filters last

The naive approach filters per-step: at each node, only keep extensions
that match some "best so far" prefix. That's wrong because the _whole_
turn determines max dice — local choices that hurt one die could enable
the other later.

Instead we collect all leaves first, then:

1. **Max-dice filter.** Compute `maxDiceUsed` across leaves. Filter
   to only those matching it. Special case: if `maxDiceUsed === 0`
   (literally nothing playable), return the empty list rather than
   the length-0 leaf — the caller (and the e2e UI) treats this as "no
   legal play" identical to the dance case.

2. **Higher-die filter.** Only meaningful when `maxDiceUsed === 1`
   AND the dice are not doubles (with doubles the four "dice" all
   share a value). We then check whether _both_ die values appear in
   the unfiltered leaf set. If yes, both dice are individually
   playable but never together — apply the rule and keep only leaves
   that consumed the higher die. If only one die appears, the search
   already restricted to it and no further filtering is needed.

### 4. `lastTurnDanced` flag in `GameState`

When `RollDice` rolls and the rolling side is danced, the reducer:

- clears `dice` (so the UI shows placeholder dice),
- advances `sideToMove` (the rolling side has forfeited),
- sets `lastTurnDanced` to the side that just forfeited.

The flag is cleared by every other action that produces a meaningful
state change (next normal `RollDice`, `MoveChecker`, etc.). Because
`SelectSource`/`ClearSelection` only adjust selection, they leave the
flag intact — that's deliberate so a UI tap after the dance doesn't
silently drop the notice.

**Alternative considered:** not signalling the dance in state at all.
The reducer would silently advance sides, and the UI would have to
infer "the previous turn was a dance" from a transition (dice was
null, side flipped, and the previous side had bar > 0). That's
fragile; a single explicit flag is simpler.

### 5. Schema bump 1 → 2

`lastTurnDanced` extends the persisted shape, so `SCHEMA_VERSION` is
bumped to 2. `loadGame` returns null on mismatch — v1 saves are
silently discarded and the user starts a fresh game. This matches the
project policy in CLAUDE.md (#6) and PRD §5.6.

The `isPlainGameStateShape` check in `persistence.ts` was also
extended to require `'lastTurnDanced' in o`; even though the version
gate already discards v1 saves, keeping the shape gate honest avoids
silent acceptance if a corrupted v2 blob lands without the field.

### 6. Hit detection lives on `applySingleMove`, not `moveOneChecker`

The Sprint 2 `moveOneChecker` (in `rules/board.ts`) had a "replace
opposing single checker" simplification that did not route the hit
checker to the bar. Rather than mutate that primitive (which is used
by board-level tests as a low-level move helper without rule
semantics), Sprint 4 introduces `applySingleMove` in `turnPlay.ts` and
the reducer routes through it. `moveOneChecker` is retained for board-
shape tests and any future low-level scenarios; `applySingleMove` is
the rules-engine canonical move.

## Consequences

- `src/rules/turnPlay.ts` is the new central module; its public API
  consists of `applySingleMove`, `isDanced`, `legalTurnPlays`, and
  `distinctLegalEndPositions`. The AI in Sprint 6 reaches for
  `legalTurnPlays`; the Show Moves overlay in Sprint 8 reaches for
  `distinctLegalEndPositions`.
- Schema bump means existing browsers with a v1 save will start a
  fresh game on first load after upgrade. This is acceptable per the
  CLAUDE.md invariant ("mismatched schema → discard and start fresh"),
  and there are no v1 production users yet — the project is pre-
  release.
- The reducer no longer imports `moveOneChecker`; `applySingleMove` is
  called directly. `getPoint` is still imported for `sideHasCheckerAt`.
- Coverage on `turnPlay.ts` is 100% lines / 95.83% branches; the two
  uncovered branches are defensive `idx < 0` and a no-op chain
  termination.
- The dance UX is currently a plain `<span>` next to the controls.
  Sprint 8 will replace this with a styled toast that fades after a
  few seconds; the underlying state field stays as-is.
