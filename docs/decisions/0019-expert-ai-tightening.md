# ADR-0019 — Expert AI tightening (slip removed, key-point + back-checker heuristics)

- **Date:** 2026-05-22
- **Status:** Accepted
- **Phase:** Phase 2

## Context

Playtesting feedback: the Expert opponent is too beatable. Expert as
originally implemented (Sprint 6) is a single-ply greedy evaluator with
the `EXPERT_WEIGHTS` heuristic and a deliberate 5% "slip" to the
second-best play, per PRD §3.2:

> Picks the best move ~95% of the time; small slip otherwise. Full
> positional heuristic, careful blot-exposure weighting.

Two structural weaknesses contribute to its beatability:

1. The 5% slip is pure noise — every twentieth turn it hands the user
   a free positional gift.
2. The heuristic has no notion of **key points** (the 5-point, the
   bar-point, the 20-point golden anchor) or of the **escape
   pressure** on back checkers. As a result it makes plausible but
   inferior structural choices: it'll happily make point 4 over point
   5, or leave back checkers parked on the 24-point when better
   escape candidates exist.

The user picked the "tighten existing Expert" option over a new
lookahead tier (`expert+`). This ADR records the deviation from PRD
§3.2 and the new heuristic terms so the change is auditable.

## Options considered

1. **New `expert+` strategy with 2-ply expectimax search.** The textbook
   strength jump (averages each candidate against the opponent's best
   response over the 21 distinct dice rolls). Significantly stronger
   but ~21–50× CPU per turn; would need a Web Worker and a "thinking…"
   indicator to stay snappy. Deferred — bigger change than the user
   wanted right now.
2. **Tighten the existing Expert in place.** Remove the slip; add
   missing heuristic terms; raise the relevant weights. Small,
   reversible, no UI changes, no async plumbing. **Chosen.**
3. **Self-play weight tuning.** Run thousands of self-play games and
   gradient-free optimise weights. Worth doing once we have a
   stronger top tier to optimise against. Not now.

## Decisions

### 1. Remove the 5% slip

`src/ai/expert.ts` no longer samples `context.rng`. It always returns
the top-ranked legal play (ties broken by original index, identical to
the prior tie-break path). This deviates from PRD §3.2's "picks the
best move ~95% of the time" — the deviation is intentional and is the
load-bearing reason this ADR exists.

The strategy remains deterministic: same `(legalPlays, board, side,
dice)` → same play. No determinism property changes for tests.

### 2. Add `keyPoints` heuristic

New pure function `keyPoints(board, side)` in `src/ai/heuristics.ts`
returns the count of side-owned key points (≥ 2 checkers) from a
fixed table:

- White's key points: **5** (the 5-point), **7** (the bar-point),
  **20** (the golden anchor).
- Black's key points: **18** (bar), **20** (the 5-point at black's
  end), **5** (the golden anchor at black's end).

Range 0..3. Only one side can own a given point, so the differential
`keyPoints(side) − keyPoints(opp)` does not double-count overlap.

`EXPERT_WEIGHTS.keyPoints = 5` — Expert actively fights for these
points. `DEFAULT_WEIGHTS.keyPoints = 2` — Intermediate notices them
but doesn't reorder its priorities around them.
`BEGINNER_WEIGHTS.keyPoints = 0`.

### 3. Add `backCheckers` heuristic

New pure function `backCheckers(board, side)` returns the count on the
single deepest back point — index 24 for white, index 1 for black.
The 20-point/5-point anchors are rewarded separately via `keyPoints`,
so this penalty does not discourage a healthy golden-anchor structure;
it specifically applies pressure to the starting back-checker stack
that hasn't escaped.

`EXPERT_WEIGHTS.backCheckers = -1.5` (small but persistent escape
pressure). Intermediate and Beginner: 0.

### 4. Raise Expert's `blotExposure` weight from -1.0 to -1.5

Combined with the new structural rewards, the increase makes Expert
more reluctant to leave a blot for marginal positional gain. Within
the same evaluator, so no architectural change.

### 5. No PRD update

PRD §3.2 is left as-is, with this ADR as the canonical record of the
deviation. If a future tier (e.g., `expert+` with lookahead) lands,
that work should update the PRD's difficulty-tier table holistically
rather than touching it twice.

## Consequences

**Stronger Expert.** Subjective from the user; objectively the
existing `tests/unit/strategyStrength.test.ts` (Expert vs. Beginner,
seeded 20-game sample) still passes and Expert can only have improved
relative to Beginner. We do not currently have an Expert-vs-Expert
regression test because there was nothing weaker to compare against —
if the new top tier (`expert+`) is ever added, that gives us a paired
strength benchmark to lock in.

**No async, no Worker, no UI change.** Move latency is unchanged.

**`EvaluationWeights` interface grew by two fields.** All three weight
presets (`DEFAULT_WEIGHTS`, `EXPERT_WEIGHTS`, `BEGINNER_WEIGHTS`) were
updated. Any future caller defining a custom `EvaluationWeights`
literal must include `keyPoints` and `backCheckers` (TypeScript will
enforce this).

**Reversibility.** Single-commit revert restores prior behaviour: drop
the two new heuristic functions, drop the two new weight fields,
restore the slip in `expert.ts`. No data migration, no persisted
schema change.

## Future work

- `expert+` with 2-ply expectimax search remains the next strength
  lever and is the textbook step. Implement as a new `AIStrategy`
  per CLAUDE.md invariant #3 (don't mutate existing tiers).
- Bear-off wastage and builder-count heuristics would further refine
  the evaluator; deferred because their value is sensitive to weight
  tuning that we haven't done.
- Self-play weight optimisation, once we have a stronger reference
  opponent to tune against.
