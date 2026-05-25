# ADR-0021: Doubling cube — slice 2 (AI cube competence per difficulty)

- **Date:** 2026-05-25
- **Status:** Accepted
- **Phase:** 2 (Doubling cube)

## Context

ADR-0020 shipped slice 1 of the doubling cube: mechanics, UI, Crawford
handling, with the AI auto-accepting every double and never offering.
Slice 2 (this ADR) adds real cube competence per difficulty so the
human can play a credible match-with-cube.

The PRD §3.10 spec:

> AI cube competence scales with difficulty: expert plays near-correct
> double/take/drop decisions; beginner barely uses the cube.

We do **not** have a proper equity calculator (no rollouts, no neural
net). We do have a fast positional evaluator in `src/ai/heuristics.ts`
that already drives move selection. The cube decision is layered on top
of a new pure proxy, `cubeWinChance`.

## Decisions

### 1. `cubeWinChance(board, side)` — win-probability proxy

A new pure heuristic in `src/ai/heuristics.ts` returns an estimated
win probability in `[0.05, 0.95]`. The signal is a logistic of the
pip-count differential with two small structural adjustments:

```ts
chance = 1 / (1 + exp(-pipDiff / 15))
       - 0.005 × blotExposureDiff
       - 0.05  × barCheckerDiff
```

Logistic with scale `k = 15` was chosen because it lines up reasonably
well with equity tables for racing positions:

| pip lead | chance |
| -------- | ------ |
| 0        | 50%    |
| 5        | 58%    |
| 10       | 66%    |
| 15       | 73%    |
| 30       | 88%    |

The blot-exposure adjustment is differential — bidirectional contact
games (both sides exposed) wash out. A 30/36 differential exposure
shifts chance by ~0.15.

The proxy is **not** an equity calculator. It works well in races and
mediocrely in contact positions; this is fine for the take/drop
threshold (~25%) where the position has usually settled into something
the proxy reads accurately. It is documented as a proxy and the cube
decisions are robust to ±5% noise around it.

Clamping to `[0.05, 0.95]` reflects that dice can rescue any position
and topple any other — there is no "100% won" position in backgammon.

### 2. `AIStrategy` gains two cube methods (no longer optional)

```ts
interface AIStrategy {
  readonly id: AIStrategyId;
  readonly displayName: string;
  chooseTurnPlay(legalPlays, context): TurnPlay;

  // ADR-0021:
  shouldOfferDouble(context: AICubeContext): boolean;
  shouldAcceptDouble(context: AICubeContext): boolean;
}

interface AICubeContext {
  readonly board: Board;
  readonly side: Side;
  readonly match: MatchState;
  readonly rng: Rng;
}
```

The methods are required (not optional). Making them mandatory keeps
the contract explicit — a strategy that didn't declare them would
otherwise silently default to "never offer / always accept" via the
existing slice-1 placeholder, which is exactly what beginner does
but is the wrong default for a new strategy.

`AICubeContext` is separate from `AIStrategyContext` because cube
decisions happen **before** dice are rolled — there is no `dice` field
to share. Match state is exposed in full so future tuning (e.g.,
"too good to take" near match point) can land without an interface
change.

### 3. Per-strategy thresholds

| Strategy     | shouldOfferDouble | shouldAcceptDouble |
| ------------ | ----------------- | ------------------ |
| Beginner     | never             | accept iff p ≥ 18% |
| Intermediate | 60% ≤ p ≤ 75%     | accept iff p ≥ 25% |
| Expert       | 55% ≤ p ≤ 78%     | accept iff p ≥ 22% |

**Beginner.** Per PRD's "barely uses the cube," beginner never offers.
The 18% take-point is slightly more permissive than the correct 25% so
the beginner takes too liberally — a realistic beginner mistake.

**Intermediate.** Standard textbook window: 60–75% for offers, 25%
take-point. Below 60% is too risky; above 75% is "too good to double"
(playing on for the gammon is worth more than locking in the cube).
The 25% take-point is the classic derivation (you risk 2× the cube
to save 1×, breakeven at p = 1/4).

**Expert.** Slightly wider window on both ends. The 55% lower bound
reflects confidence in the proxy; the 78% upper bound recognises
"too good" a touch earlier. The 22% take-point is 3 points below
intermediate's, capturing the equity value of holding the cube
after taking (the re-double right is worth ~3% in standard tables).

These thresholds are tuned to playtest well, not to match any
specific equity table. They are constants inside each strategy file
so playtest tuning means editing one number.

### 4. Both cube methods defer to `canOfferDouble`

For `shouldOfferDouble`, intermediate and expert call
`canOfferDouble(match, side)` first and return false on any
match-state-level disqualifier (Crawford, pending offer, cube at 64,
opponent owns cube). The reducer also gates `OfferDouble` on
`canOfferDouble`, so this is belt-and-braces — but it means the
strategy's "should I?" question matches the reducer's "will it
accept this?" answer, which keeps the GameProvider driver simpler.

Beginner's `shouldOfferDouble` short-circuits to `false` without
checking — it never offers regardless.

### 5. GameProvider AI driver gains a cube path

Two effects in `src/ui/GameProvider.tsx`:

**Offer-response effect.** Fires when `state.match.pendingOffer`
changes. When the offer's `offeredBy === humanSide` (so the AI is
the recipient), it calls `strategy.shouldAcceptDouble(...)` and
dispatches `AcceptDouble` or `DropDouble`. Replaces the slice-1
auto-accept.

**Offer-before-roll path in the existing AI turn driver.** At the
start of the AI's turn (sideToMove ≠ humanSide, dice null, no
pendingOffer), before dispatching `RollDice`, the driver consults
`strategy.shouldOfferDouble(...)`. On true: dispatches `OfferDouble`
and returns. The reducer blocks `RollDice` while pendingOffer is
set; the human responds via `DoubleOfferDialog`, the response
clears the offer, and the AI driver re-fires (its deps now include
`state.match.pendingOffer`) to proceed with the roll.

This gives the canonical flow:

```
human turn (offered double) -> AI takes/drops
  -> if take: human rolls + plays
  -> if drop: game over

AI turn start
  -> AI considers offering
  -> if offers: human takes/drops via dialog
       -> if take: AI rolls + plays
       -> if drop: game over
  -> if not: AI rolls + plays
```

No retries, no re-entry — the `aiInFlightRef` guard from slice 1
still prevents the turn-driver from running twice.

### 6. The cube proxy is not a rollout

We considered (and rejected) a small N-rollouts proxy where each cube
decision rolls a few simulated games forward. The blockers:

- The AI strategy module is purely synchronous and bound to the React
  effect cycle. A multi-second cube decision would pin the UI.
- Rollouts require a non-trivial opponent model (you can't roll out
  against a random opponent — the equity is wrong). The strategies
  would need to recursively choose moves, which scales poorly.
- The win-chance proxy is good enough for the take/drop boundary in
  practice. Doubling decisions are forgiving — 50/65/75 vs 55/68/78
  doesn't change the human's experience materially.

If a Phase-3 expert-plus strategy lands (PRD §3.3 / §6 stretch goal),
it can override `shouldOfferDouble` / `shouldAcceptDouble` with a
rollout-based variant via the existing interface.

## Consequences

- The AI now plays the cube. Intermediate doubles in clear leads and
  takes correctly; expert is slightly tighter on both ends. Beginner
  never offers and takes too liberally, matching the PRD's "barely
  uses the cube" target.
- The slice-1 auto-accept effect is removed; all cube responses now
  go through the strategy.
- `AIStrategy` interface widened — any third-party strategy
  implementation (none exist yet, but the structure invites it) must
  add the two methods.
- Persistence schema is unchanged (cube state was already widened in
  slice 1 / ADR-0020). v7 saves remain valid.
- New file: `tests/unit/strategyCube.test.ts` (18 tests). New file:
  `tests/component/GameProviderCube.test.tsx` (6 tests). `cubeWinChance`
  is covered by 5 unit tests in `tests/unit/heuristics.test.ts`.

## Alternatives considered

- **Optional methods on AIStrategy.** Rejected — silently defaulting
  to "never offer / always accept" hides bugs in new strategies.
- **Use match score in cube decisions.** Considered. "Too good to
  take" thresholds shift near match point. Deferred — playtest first;
  if a 7-point match feels off near 6-away, revisit.
- **Per-strategy `cubeWinChance` variants.** Considered (beginner sees
  more noise; expert weights blot exposure higher). Rejected: the
  thresholds already differentiate the strategies, and a noisier
  beginner would make its already-permissive take decisions even
  more erratic.
- **Gammon-aware cube decisions** (recognising when to play on for
  the gammon vs. cash with a double). Deferred — would need a
  separate `gammonChance` proxy; the current "too good to double"
  upper bound (75/78%) captures the gross case but misses the
  subtlety. Phase 3 if needed.
