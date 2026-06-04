# Sprint 12 — `expert-plus`: lookahead-search AI tier

**Status:** Draft (spec only — not yet started)
**Phase:** Phase 3 (PRD §6.3 — "Lookahead-based stronger Expert")
**Companion to:** `PRD.md`, `IMPLEMENTATION_PLAN.md`, `docs/decisions/0019-expert-ai-tightening.md` (the Expert tightening this sprint deliberately _follows_, not replaces)

---

## 1. Why

Per ADR-0019 §"Future work", the next strength lever after tightening Expert is a new tier that does **forward search**. The current Expert is a single-ply greedy evaluator: it ranks `(resultingBoard) → score` under `EXPERT_WEIGHTS` and picks the top. It has no model of the opponent's reply, so it systematically misreads blot exposure ("an opposing checker 6 pips behind a blot" is just one term in a linear sum, not a real probability of getting hit next turn) and overvalues structural gains that the opponent can immediately punish.

The textbook strength jump in backgammon engines is **2-ply expectimax**: for each candidate play, enumerate all 21 distinct opposing dice combinations, find the opponent's best reply under the same evaluator, weight by dice probability, sum. That single addition — combined with a richer static evaluator — closes the largest known gap in the current AI.

This sprint ships that tier as a **new** `AIStrategy` per CLAUDE.md invariant #3 ("strategies must be addable without modifying existing ones"). Existing Beginner / Intermediate / Expert are untouched.

## 2. Goal

A `expert-plus` difficulty option that:

1. Plays measurably stronger backgammon than Expert in a seeded head-to-head (target: ≥ 60% win rate over a 40-game sample).
2. Computes a move in **under 500 ms** on a 2020-class laptop (PRD §4 NFR). Stretch: under 250 ms.
3. Plugs into the existing `AIStrategy` interface and the difficulty-picker UI with no architectural churn.
4. Ships with the same four-tier test coverage bar as every other sprint (unit, integration, component, e2e) and a strength regression test that locks in the win-rate gap.

## 3. Design

### 3.1 The strategy: `ExpertPlusStrategy`

New file `src/ai/expertPlus.ts`. Implements `AIStrategy`.

**Move selection** is 2-ply expectimax with selective search:

```
chooseTurnPlay(legalPlays, ctx):
  1. Score every legal play with evaluatePosition(EXPERT_PLUS_WEIGHTS).
  2. Keep the top K candidates (K = SEARCH_BREADTH, initially 8). Drop the rest.
  3. For each surviving candidate:
       expectedReply = 0
       for each of the 21 distinct opposing dice combos (d1, d2):
         opponentPlays = legalTurnPlays(candidate.resultingBoard, opp, dice)
         if opponentPlays.length == 0:
           # opponent danced — that's good for us
           replyScore = evaluatePosition(candidate.resultingBoard, side)
         else:
           # opponent picks the play that MINIMIZES our score
           replyScore = max over opponentPlays of
                        evaluatePosition(reply.resultingBoard, side, EXPERT_PLUS_WEIGHTS)
                        # i.e. opponent maximizes their own score = minimizes ours.
                        # (Compute from `side`'s perspective; opponent will choose
                        #  the move that scores lowest for `side`.)
         weight = dice_weight(d1, d2)   # 2/36 for non-doublets, 1/36 for doublets
         expectedReply += weight * replyScore
  4. Pick the candidate with the highest expectedReply.
  5. Tie-break by static score, then original index. Fully deterministic.
```

Notes:

- **Dice enumeration**: 21 distinct ordered-as-unordered combos, with weights summing to 36/36 = 1. Concretely: 15 non-doublets {(1,2), (1,3), …, (5,6)} at 2/36 each = 30/36; 6 doublets {(1,1), …, (6,6)} at 1/36 each = 6/36.
- **Opponent move pruning at depth 1**: enumerating _all_ opponent plays per dice combo is the expensive part. Real engines prune by static-score top-M before the recursion. We expose `OPPONENT_BREADTH` (default: unbounded — take the full reply set and pick the max) as a tuneable; benchmarking decides whether to lower it.
- **No RNG calls**. The strategy is fully deterministic in `(legalPlays, board, side, dice)`. This is critical so seeded strength tests are reproducible.
- **Search constants live in a dedicated config file** — see §3.3a.

### 3.2 The evaluator: `EXPERT_PLUS_WEIGHTS` + new heuristic primitives

A 2-ply search amplifies whatever the static evaluator measures. Adding lookahead to a thin evaluator gives weak gains; adding it to a richer evaluator gives compounding gains. So this sprint extends `heuristics.ts` with four new pure primitives:

| Primitive                        | Purpose                                                                                                                                                                                                  | Signature                |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `containment(board, side)`       | Reward for trapping opponent back-checkers behind a prime. Returns `(# opp checkers in our outer/home board ahead of our furthest-back prime point) × primeLength(side)`.                                | `(Board, Side) → number` |
| `builders(board, side)`          | Count of inner-board "builders" — loose checkers within direct-die reach (1–6 pips) of an open inner-board point. Rewards positions that _threaten_ to make points next turn even when this turn didn't. | `(Board, Side) → number` |
| `effectivePipCount(board, side)` | Pip count adjusted for **wastage** on the 1-point and 2-point during bear-off (the Keith count formula, conservative variant). Replaces `pipCount` inside the race-mode branch of `evaluatePosition`.    | `(Board, Side) → number` |
| `closeoutProximity(board, side)` | Score in `[0, 6]`: number of home-board points held + 0.5 × number of home-board points with builders within reach. Asymptotes at 6 (a closeout).                                                        | `(Board, Side) → number` |

These are added to the existing `EvaluationWeights` interface as **optional** fields (so existing `DEFAULT_WEIGHTS` / `EXPERT_WEIGHTS` / `BEGINNER_WEIGHTS` literals don't need to change — they default to 0 when absent). `EXPERT_PLUS_WEIGHTS` is the only preset that turns them on.

`evaluatePosition` gains four conditional terms (skipped when the weight is 0 — cheap branch, important for race-mode loops). Race mode uses `effectivePipCount` when the weight is set, falling back to `pipCount` otherwise.

### 3.3a Tuneable parameters: `src/ai/expertPlusConfig.ts`

All knobs that playtesting / self-play tuning will want to touch live in a dedicated config module. The strategy and the heuristics import from it; nothing else is configured at call sites. The shape:

```ts
// src/ai/expertPlusConfig.ts
import type { EvaluationWeights } from './heuristics';

/** Root-ply: how many top static-scored candidates survive to expectimax expansion. */
export const SEARCH_BREADTH = 8;

/**
 * Opponent-ply: how many of the opponent's top static-scored replies to consider
 * when picking their worst-for-us response. `Infinity` = no pruning (consider all).
 * Lower this only if the perf benchmark forces it; opponent pruning is a strength
 * regression risk.
 */
export const OPPONENT_BREADTH = Infinity;

/** Per-turn wall-clock budget the perf benchmark gates against. */
export const TIME_BUDGET_MS = 1000;
/** 95th-percentile soft ceiling for the perf benchmark. */
export const TIME_BUDGET_P95_MS = 1500;

/** Cube: offer when win chance is at least this AND the worst-roll adjusted chance stays at or above OFFER_MIN_WORST_ROLL. */
export const OFFER_LOW = 0.58;
/** Cube: "too good to double" upper bound — above this, play on for the gammon. */
export const OFFER_HIGH = 0.78;
/** Cube: floor on the worst-roll-adjusted win chance for offering. */
export const OFFER_MIN_WORST_ROLL = 0.5;
/** Cube: accept any double at or above this win chance. */
export const TAKE_POINT = 0.2;

/** Static-evaluation weights used by both root scoring and depth-1 evaluation. */
export const EXPERT_PLUS_WEIGHTS: EvaluationWeights = {
  pip: -1,
  blot: -3,
  blotExposure: -1.8,
  pointsHeld: 4,
  homeBoardPoints: 9,
  primeLength: 7,
  barPenalty: -25,
  keyPoints: 6,
  backCheckers: -2,
  // New optional terms (default to 0 in other presets):
  containment: 2,
  builders: 1.5,
  effectivePipCount: -1, // applied in race mode instead of `pip`
  closeoutProximity: 4,
};
```

The initial numeric values above are starting points, _not_ tuned. The sprint's strength regression test is the gate that decides whether the defaults are good enough; if not, the constants are the knobs and the strategy code does not change.

**Rationale for a dedicated file** (vs. module-level `const`s in `expertPlus.ts`): future tuning sprints will want to brute-force search over these values, possibly via a script that imports and overrides them, and possibly via a `--config=path/to/override.json` flag on a self-play CLI we haven't built yet. Centralising the surface keeps that future work mechanical. It also makes the diff for "we re-tuned `expert-plus` after self-play" small and reviewable.

**What does NOT go in this file**: the dice-combo enumeration (a derived fact, not a tuneable), `racePosition`'s definition (a rules concept, lives in heuristics), and any UI strings ("Expert+" label lives with the settings UI).

### 3.3 Cube competence

`shouldOfferDouble` and `shouldAcceptDouble` use the same `cubeWinChance` proxy as Expert but with **tighter thresholds** AND a **1-ply adjustment**:

- Offer when `cubeWinChance(board, side) ≥ OFFER_LOW` AND `cubeWinChance(board, side)` after the _worst_ dice roll for `side` is still `≥ OFFER_MIN_WORST_ROLL`. The second clause is what makes the AI not double into volatile positions.
- "Too good to double" cap at `OFFER_HIGH` — play on for the gammon when ahead by that much.
- Accept when `cubeWinChance ≥ TAKE_POINT` (slightly under textbook 25% to keep the cube — same reasoning as Expert, sharper).

The 1-ply adjustment costs 21 extra `cubeWinChance` evaluations — a few microseconds. No search needed.

All four thresholds live in `expertPlusConfig.ts` (§3.3a). Playtesting tunes the constants; the strategy code does not change.

### 3.4 Integration

| File                                                     | Change                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/ai/expertPlus.ts`                                   | New — the strategy class + singleton export. Imports all knobs from `expertPlusConfig.ts`.                                                                                                                                                                                                                                               |
| `src/ai/expertPlusConfig.ts`                             | New — tuneable constants surface (see §3.3a): search breadth, opponent breadth, time budget, cube thresholds, `EXPERT_PLUS_WEIGHTS`.                                                                                                                                                                                                     |
| `src/ai/heuristics.ts`                                   | Add `containment`, `builders`, `effectivePipCount`, `closeoutProximity`. Extend `EvaluationWeights` with four optional fields. Wire conditional terms into `evaluatePosition`. (Note: `EXPERT_PLUS_WEIGHTS` lives in `expertPlusConfig.ts`, not here — the other presets stay in `heuristics.ts` because they are not tuneable surface.) |
| `src/ai/strategy.ts`                                     | Extend `AIStrategyId` union: `'beginner' \| 'intermediate' \| 'expert' \| 'expert-plus'`.                                                                                                                                                                                                                                                |
| `src/ai/index.ts`                                        | Re-export `expertPlusStrategy`, the new heuristic functions, and the config module (`export * as expertPlusConfig from './expertPlusConfig'` — namespaced so consumers see it's tuneable surface, not invariant). Add `'expert-plus'` to `ALL_STRATEGY_IDS`. Extend `strategyById` switch.                                               |
| `src/state/settings.ts`                                  | Add `'expert-plus'` to whatever validator/enum lives there; bump persistence schema if difficulty is part of the persisted blob and the new variant would cause a load failure on old saves.                                                                                                                                             |
| `src/ui/Settings.tsx` (or wherever difficulty is picked) | Add the new option with label "Expert+". Tooltip / helper text: "Looks ahead to your reply. Slow turns, very strong."                                                                                                                                                                                                                    |
| `tests/...`                                              | See §4.                                                                                                                                                                                                                                                                                                                                  |

**Persistence schema**: `Settings.difficulty` is currently `'beginner' \| 'intermediate' \| 'expert'`. Adding `'expert-plus'` is a backward-compatible widening for _writes_ but old saves still hold one of the three legal values, so no migration needed; the schema bump policy (CLAUDE.md / PRD App. A) only fires on incompatible changes. **Verify against `src/state/persistence.ts` during implementation** — if the validator is exhaustive enum-list–based, it will reject the new variant on write only, not on read, so existing saves stay valid. If a bump _is_ required, log an ADR.

### 3.5 Performance plan

**Budget**: `TIME_BUDGET_MS = 1000` per turn (relaxed from the original PRD §4 NFR of 500 ms — see ADR-0025 for the rationale; trading some latency for stronger play is the explicit goal of this tier). Stretch: 500 ms.

**Back-of-envelope** for a typical mid-game position:

- ~30 legal plays at root → prune to `SEARCH_BREADTH = 8`.
- 21 dice combos × 8 candidates = 168 calls to `legalTurnPlays` at depth 1.
- Each depth-1 call yields ~10–25 plays; we evaluate all and take the max → ~3000 `evaluatePosition` calls.
- Plus the cost of `legalTurnPlays` itself, which is a DFS over per-die moves and currently the dominant cost.

The unknown is `legalTurnPlays` latency in practice. **Sprint deliverable includes a benchmark** (`tests/integration/expertPlusPerf.test.ts`) that runs the strategy from 5 representative positions (opening, early contact, mid contact, late contact, race) and asserts a median-turn time ≤ `TIME_BUDGET_MS`. If the median exceeds budget, the fallback levers, in order:

1. Reduce `SEARCH_BREADTH` from 8 → 6 → 4 (change the constant in `expertPlusConfig.ts`; no code change).
2. Set `OPPONENT_BREADTH` to a finite value (10 → 5 → 3) — pruning the opponent's reply set. Strength-regression risk; verify the 60% gate still holds at each step.
3. Memoize `legalTurnPlays(board, side, dice)` within a turn (board canonicalisation is non-trivial; defer unless needed).
4. Move the search to a Web Worker and add a "thinking…" indicator (this is what ADR-0019 §"Future work" anticipated). This is a UI-visible change; if it lands, an ADR captures it.

The benchmark is the gate. Implementation may not ship until the gate is green; the first two levers are pure constant changes in `expertPlusConfig.ts`; the latter two are architectural changes that need their own ADR.

### 3.6 Non-goals

- **No neural network.** Training infrastructure and licensing are out of scope. The evaluator stays a hand-tuned linear combination of pure features. (GNU Backgammon's pre-trained weights are GPLv3 — incompatible with our licensing posture.)
- **No 3-ply.** The compute multiplier (~21× more) breaks the budget without aggressive pruning that would need its own sprint.
- **No rollouts.** Conceptually simpler but blows the time budget at any reasonable sample size.
- **No self-play weight tuning.** ADR-0019 §"Future work" flagged it; still worth doing eventually, but a separate sprint that uses `expert-plus` as the reference opponent.
- **No change to Expert.** Existing Expert stays exactly as ADR-0019 left it. This sprint adds a tier; it does not replace one.

## 4. Test plan

The four-tier test bar from CLAUDE.md applies. Specific additions:

### 4.1 Unit (`tests/unit/`)

**`tests/unit/expertPlus.test.ts`** — strategy contract + behaviour.

- **Legality**: returns a member of `legalPlays` for a variety of seeded positions.
- **Determinism**: same `(legalPlays, board, side, dice)` → same play across 100 invocations (no RNG dependence).
- **Single-play short-circuit**: returns the lone play when `legalPlays.length === 1`, without invoking the search.
- **Search prefers safer plays under threat**: hand-build a position where the static-best play leaves a direct-6 blot against an opposing anchor, and a slightly worse static play covers it. Assert `expertPlus` picks the safer one and `expert` picks the riskier one — locks in the lookahead value.
- **Search prefers boldness when reply is harmless**: opposite hand-built position where the static-best play leaves a blot but the opponent has no checker that can reach it. Assert `expertPlus` picks the bold play (proving it isn't blindly safe).
- **Cube decisions**: tighter than Expert. Assert it offers in a position where Expert offers AND `cubeWinChance` is comfortably inside the window; declines to offer in a volatile position where the worst-roll adjustment drops below `OFFER_MIN_WORST_ROLL`. Assert it accepts at `TAKE_POINT` and rejects just below it. (Thresholds imported from `expertPlusConfig.ts` so retuning the constants does not break the tests.)

**`tests/unit/heuristics.test.ts`** — extend.

- `containment`: known positions where the opponent has 0 / 1 / 2 back-checkers behind a 3-prime / 5-prime / 6-prime. Assert correct counts.
- `builders`: known positions with builders at varying distances from open inner-board points. Assert count.
- `effectivePipCount`: equals `pipCount` for the starting position (no wastage); diverges by the Keith correction for stacked-1-point endgames.
- `closeoutProximity`: asserts 6 for a full closeout, 0 for opening, scales monotonically as home-board points are made.
- `evaluatePosition` with `EXPERT_PLUS_WEIGHTS` is symmetric (white-vs-black flip flips the sign) and changes monotonically as features are added.

### 4.2 Integration (`tests/integration/`)

**`tests/integration/strategyStrengthExpertPlus.test.ts`** — the regression that protects the strength claim.

- Plays N = 40 seeded games of `expert-plus` vs. `expert` from the starting position with seeded dice. Alternates seats. Asserts `expert-plus` wins ≥ 60% of decided games. Same harness pattern as `tests/unit/strategyStrength.test.ts`.
- N = 40 chosen so the 60% threshold is unlikely to flake (binomial; 60% true rate gives ~95% probability of observing ≥ 24/40). If real win rate is meaningfully under 60% the sprint isn't done.
- Also runs `expert-plus` vs. `beginner` and `expert-plus` vs. `intermediate` over 20 games each — asserts ≥ 80% and ≥ 70% respectively. Sanity check that nothing pathological happened.

**`tests/integration/expertPlusPerf.test.ts`** — the performance gate.

- 5 representative seeded positions × 10 trials each. Asserts the median turn time ≤ `TIME_BUDGET_MS` (1000 ms) and the 95th percentile ≤ `TIME_BUDGET_P95_MS` (1500 ms). Thresholds are imported from `expertPlusConfig.ts` — they are _not_ hard-coded in the test, so re-tuning the constants automatically retunes the gate.
- Reports the measurements (median, p95, max) on every run so tuning sees the headroom.
- The test is allowed to be quarantined behind an env flag if CI runs are too noisy for wall-clock thresholds — but at minimum it must run locally and produce a number that the sprint reviewer checks.

### 4.3 Component (`tests/component/`)

- **Settings panel**: renders four difficulty options including "Expert+". Selecting it persists; on reload the choice survives.
- **Difficulty-picker a11y**: each option has a usable ARIA label.

(One file, ~30 lines. Most of the existing settings tests parameterise over the difficulty list so this should be a small additive change.)

### 4.4 E2E (`tests/e2e/`)

**`tests/e2e/expertPlus.spec.ts`** — happy-path smoke on desktop Chrome and iPad-Safari emulation.

- Start a game, select Expert+ from settings, roll, make a move, click Done. Assert the AI's reply lands within 2 × `TIME_BUDGET_MS` wall-clock (loose bound to absorb test-environment variance; the perf gate in §4.2 is the strict one). Cover one full game-ending bear-off too to exercise race-mode (`effectivePipCount`) under the search.

### 4.5 Coverage

Pure modules target ≥ 95% per CLAUDE.md. `expertPlus.ts` and the new heuristic primitives in `heuristics.ts` must hit that bar — the lookahead loop has only a couple of branches and is straightforward to cover; the new heuristics are pure mathematical functions.

## 5. Definition of done

Standard DoD (CLAUDE.md / IMPLEMENTATION_PLAN.md §"Definition of Done"):

1. **Coverage**: ≥ 80% line across codebase; ≥ 95% on `src/ai/expertPlus.ts` and the new heuristic primitives in `src/ai/heuristics.ts`.
2. **All tests pass** — unit, integration, component, e2e.
3. **All files lint cleanly.**
4. **Strength regression test passes** — `expert-plus` ≥ 60% vs. `expert` over 40 seeded games. _This is the load-bearing assertion of the sprint and is non-negotiable._
5. **Performance benchmark passes** — median turn ≤ 500 ms across the 5 representative positions, or, if the synchronous path can't hit it, the Web Worker fallback is shipped behind a separate ADR.
6. **Decision log updated** — at minimum:
   - **ADR-0025 — `expert-plus`: 2-ply expectimax lookahead AI tier.** Context (this doc), options (see §1 above and ADR-0019 future-work list), decision, consequences, reversibility.
   - Any sub-decisions made under uncertainty during implementation (e.g. final value of `SEARCH_BREADTH`, choice of Keith vs. another EPC formula, whether opponent-side pruning was needed) appended either to ADR-0025 or as a brief follow-up ADR.
7. **PRD update.** PRD §3.2 (difficulty table) gains a row for Expert+. PRD Appendix B (Phase 2 close) is unchanged; a new Appendix C captures Phase 3 progress as items land.
8. **`CLAUDE.md` updated** with one line in the "Current state" section noting Phase 3's first slice has shipped.
9. **Committed to `master`.**

## 6. Risks

- **Performance underrun.** If `legalTurnPlays` is slower than estimated, the synchronous budget breaks before pruning helps. Mitigation: the §3.5 lever ladder is pre-authorised; the Web Worker is the floor.
- **Strength gain smaller than expected.** Possible if the static evaluator is already so tight that lookahead has nothing to improve. Mitigation: the new heuristic primitives are the multiplier — if they don't move the needle, ship a follow-up to tune their weights via brute-force self-play search (~hours to run locally, not a code change).
- **Cube tuning.** 1-ply cube adjustment is heuristic; could be either too tight (the AI never doubles) or too loose. Mitigation: knobs are constants; iterate. The strength regression test covers move quality; a separate `tests/integration/cubeDecisionsExpertPlus.test.ts` should pin known-good decisions from canonical cube positions if cube tuning becomes contentious.
- **Persistence rejection of `'expert-plus'`.** If the schema validator is enum-exhaustive, old code reading a new save would discard. Reverse direction (new code reading old save) is fine. Mitigation: this sprint is the only producer of the new value; nothing reads an `'expert-plus'` save with old code in production unless we ship and roll back, which is the standard sprint-level rollback policy anyway.
- **Determinism**. A bug that introduces RNG dependence in the search (e.g. `Array.sort` with a randomised comparator) breaks the strength regression test's reproducibility. The unit-test §4.1 "100 invocations same output" assertion catches this directly.

## 7. Recommended agent

Per IMPLEMENTATION_PLAN.md §"Agent delegation strategy":

- **Primary**: `backend-api-engineer` — owns `src/ai/` and `src/rules/` work, the strategy class, heuristic primitives, and the integration test harness.
- **Test support**: `senior-test-engineer` — owns the strength regression test, the performance benchmark, and the coverage gate.
- **Settings UI**: `senior-frontend-engineer` — small additive change to the difficulty picker.
- **Review**: `ui-design-specialist` for the tooltip / helper text wording on the difficulty option; `technical-documentation-writer` for the ADR draft and the PRD §3.2 row update.

Recommended order: backend writes `heuristics.ts` extensions + `expertPlus.ts` + unit tests; test engineer writes strength + performance tests in parallel against the in-progress strategy; frontend wires the settings UI last; reviewer pass; commit.

## 8. Out-of-scope follow-ups (for future sprints, not this one)

- Self-play weight tuning of `EXPERT_PLUS_WEIGHTS` once `expert-plus` is the stable reference opponent.
- Optional 3-ply variant with aggressive opponent-side pruning, gated behind a "Tournament" toggle in settings.
- Rollout-based cube decisions (replace the proxy in `shouldOfferDouble` / `shouldAcceptDouble`).
- Web-Worker-based AI for _all_ tiers if the perf-headroom analysis from this sprint argues for it.
- Move log "AI considered N candidates, picked X" debug overlay for transparency / explainability.
