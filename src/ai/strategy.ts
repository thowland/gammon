/**
 * AI strategy interface for Gammon.
 *
 * Sprint 6 introduces three computer opponents at three difficulty
 * levels. Each is a class that implements {@link AIStrategy}. The
 * strategy is invoked from the UI layer once per AI turn (in
 * {@link `src/ui/GameProvider.tsx`}'s effect that fires when
 * `sideToMove !== humanSide`).
 *
 * Architectural invariant (CLAUDE.md #2): **the AI cannot cheat.**
 * Strategies receive only:
 *
 *   - `legalPlays: TurnPlay[]` — the full set of legal turn-plays as
 *     enumerated by the rules engine. The strategy must return ONE of
 *     these exact references; it cannot fabricate moves.
 *   - `context.board` — the current board (read-only).
 *   - `context.side` — which side the AI is playing.
 *   - `context.dice` — the rolled dice for this turn.
 *   - `context.rng` — a {@link Rng} for tie-break randomisation. This
 *     is the same `Rng` interface used by the dice subsystem; tests
 *     pass a `seededRng(...)` so strategies are deterministic.
 *
 * What the strategies do NOT receive:
 *
 *   - Any global RNG handle. The only way they sample randomness is via
 *     the injected {@link Rng}. They cannot peek at future dice rolls.
 *   - Any internal rules-engine state. They cannot mutate the board
 *     except by returning a member of `legalPlays`.
 *   - Any access to `localStorage`, `window`, or React.
 *
 * If a strategy returns a `TurnPlay` that is not a member of
 * `legalPlays`, the UI layer treats that as an engine bug and refuses
 * to apply it. The signature alone is a compile-time fence against
 * the most common cheat — fabricating moves that bypass legality.
 *
 * Pure module: no DOM, no React, no `localStorage`.
 */

import type { Board, Side } from '../rules/board';
import type { Dice } from '../dice/dice';
import type { MatchState } from '../rules/match';
import type { TurnPlay } from '../rules/turnPlay';
import type { Rng } from '../dice/rng';

/** Tag identifying which difficulty a strategy implements. */
export type AIStrategyId = 'beginner' | 'intermediate' | 'expert' | 'expert-plus';

/** Context passed to {@link AIStrategy.chooseTurnPlay}. */
export interface AIStrategyContext {
  /** The board state at the start of this turn (after the dice were rolled). */
  readonly board: Board;
  /** Which side the AI is playing. */
  readonly side: Side;
  /** The dice the AI rolled. */
  readonly dice: Dice;
  /**
   * Injected randomness source for tie-breaks and difficulty-level
   * randomisation. Tests pass `seededRng(N)` for determinism.
   */
  readonly rng: Rng;
}

/**
 * One difficulty level's move-selection policy.
 *
 * Implementations live in {@link `./beginner.ts`}, {@link `./intermediate.ts`},
 * {@link `./expert.ts`}. Shared evaluation primitives live in
 * {@link `./heuristics.ts`}.
 */
export interface AIStrategy {
  /**
   * Stable id used by persisted settings (for built-in tiers) and by
   * the registry / tournament harness (for any engine). Built-ins
   * declare this as a literal member of {@link AIStrategyId} via
   * `as const`; tournament-only engines may use any unique string.
   */
  readonly id: string;
  /** User-facing label (used by the settings UI in Sprint 8). */
  readonly displayName: string;
  /**
   * Choose one turn-play from the legal options.
   *
   * **Contract**:
   *   - MUST return one of the elements of `legalPlays`. The returned
   *     reference is compared by identity by the caller; constructing
   *     a fresh `TurnPlay` with equal-but-not-identical fields would
   *     bypass that check, but any TurnPlay member of `legalPlays`
   *     will be applied move-by-move via the rules engine, so the
   *     check is structural rather than referential. Either way,
   *     pick from `legalPlays`.
   *   - MUST be deterministic given the same `(legalPlays, context)`
   *     when `context.rng` is seeded the same way.
   *   - MUST NOT mutate any input (no in-place sort of `legalPlays`).
   *
   * Caller guarantees: `legalPlays.length >= 1`. The dance / "no legal
   * play" case is handled by the reducer (it skips the AI turn
   * entirely). A defensive throw on empty input is fine but not
   * required.
   */
  chooseTurnPlay(legalPlays: ReadonlyArray<TurnPlay>, context: AIStrategyContext): TurnPlay;

  /**
   * ADR-0021 cube competence.
   *
   * Should the AI offer a double right now? Called by the AI driver at
   * the start of the AI's turn (dice not yet rolled, no pending offer,
   * cube enabled). Implementations must NOT call the rules engine to
   * peek at future rolls; they decide from the current board, cube
   * state, and their `cubeWinChance` proxy alone.
   *
   * Returning `true` does NOT bypass legality — the reducer's
   * `OfferDouble` action still goes through `canOfferDouble`, which
   * rejects Crawford, pending-offer, cube-at-64, and ownership
   * violations.
   */
  shouldOfferDouble(context: AICubeContext): boolean;

  /**
   * Should the AI take (accept) a double offered by the opponent?
   * `true` → AcceptDouble; `false` → DropDouble. Caller guarantees
   * `context.match.pendingOffer !== null` and that the offer is
   * directed at `context.side`.
   */
  shouldAcceptDouble(context: AICubeContext): boolean;
}

/** Context passed to cube-decision methods on {@link AIStrategy}. */
export interface AICubeContext {
  /** Current board state. */
  readonly board: Board;
  /** Which side the AI is playing — the side making the decision. */
  readonly side: Side;
  /**
   * Current match state, including cube value, owner, pending offer,
   * Crawford flags, and running score. Cube decisions sometimes depend
   * on match score (e.g. "too good to take" near match point) — the
   * full state is exposed so future tuning can react.
   */
  readonly match: MatchState;
  /** Injected randomness for any per-difficulty stochastic behaviour. */
  readonly rng: Rng;
}

/**
 * Deterministic shuffle helper for use inside strategies. Lives in this
 * module so strategies don't reach for `Array.prototype.sort` with a
 * randomised comparator (which is non-uniform).
 *
 * Fisher–Yates shuffle, stable in the sense that a given `(items, rng)`
 * pair always produces the same output. Returns a fresh array; the
 * input is not mutated.
 */
export function deterministicShuffle<T>(items: ReadonlyArray<T>, rng: Rng): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.nextInt(i + 1);
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}
