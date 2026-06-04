/**
 * Expert+ AI strategy — 2-ply expectimax lookahead.
 *
 * Per Sprint 12 spec (`docs/sprint-12-expert-plus.md`). Beyond Expert's
 * single-ply greedy evaluator, Expert+:
 *
 *   1. Scores every legal turn-play with `evaluatePosition(EXPERT_PLUS_WEIGHTS)`.
 *   2. Keeps the top {@link SEARCH_BREADTH} candidates.
 *   3. For each surviving candidate, enumerates all 21 distinct opposing
 *      dice combinations, finds the opponent's best reply (the move that
 *      minimises `side`'s static score), and accumulates the dice-weighted
 *      expected reply score.
 *   4. Picks the candidate with the highest expected reply score. Ties
 *      broken by static score, then original index. Fully deterministic.
 *
 * Architectural invariants (CLAUDE.md):
 *   - Pure module: no DOM, no React, no `localStorage`, no `window`.
 *   - Strategy does NOT call the RNG — full determinism in `(legalPlays,
 *     board, side, dice)` is a load-bearing test assertion.
 *   - All tuneable constants live in `./expertPlusConfig.ts`.
 */

import type { TurnPlay } from '../rules/turnPlay';
import type { AICubeContext, AIStrategy, AIStrategyContext } from './strategy';
import type { Board, Side } from '../rules/board';
import type { Dice, DieValue } from '../dice/dice';
import { canOfferDouble } from '../rules/match';
import { legalTurnPlays } from '../rules/turnPlay';
import { cubeWinChance, evaluatePosition } from './heuristics';
import {
  EXPERT_PLUS_WEIGHTS,
  OFFER_HIGH,
  OFFER_LOW,
  OFFER_MIN_WORST_ROLL,
  OPPONENT_BREADTH,
  SEARCH_BREADTH,
  TAKE_POINT,
} from './expertPlusConfig';

/**
 * The 21 distinct dice combinations with their probability weights.
 *
 * Distinct = unordered: (1,2) and (2,1) collapse to a single combo of
 * weight 2/36; the 6 doublets are unique combos of weight 1/36 each.
 * Sum of weights = (15 × 2 + 6 × 1) / 36 = 36/36 = 1.
 */
export function expandDiceCombos(): ReadonlyArray<{ dice: Dice; weight: number }> {
  return DICE_COMBOS;
}

const DICE_COMBOS: ReadonlyArray<{ dice: Dice; weight: number }> = (() => {
  const out: { dice: Dice; weight: number }[] = [];
  for (let a = 1; a <= 6; a++) {
    for (let b = a; b <= 6; b++) {
      const weight = a === b ? 1 / 36 : 2 / 36;
      out.push({
        dice: { d1: a as DieValue, d2: b as DieValue },
        weight,
      });
    }
  }
  return out;
})();

class ExpertPlusStrategy implements AIStrategy {
  readonly id = 'expert-plus' as const;
  readonly displayName = 'Expert+';

  chooseTurnPlay(legalPlays: ReadonlyArray<TurnPlay>, context: AIStrategyContext): TurnPlay {
    if (legalPlays.length === 0) {
      throw new Error('ExpertPlusStrategy.chooseTurnPlay: legalPlays is empty');
    }
    if (legalPlays.length === 1) return legalPlays[0]!;

    const opp: Side = context.side === 'white' ? 'black' : 'white';

    // Root scoring with original-index tie-break for determinism.
    const scored = legalPlays.map((play, originalIndex) => ({
      play,
      score: evaluatePosition(play.resultingBoard, context.side, EXPERT_PLUS_WEIGHTS),
      originalIndex,
    }));
    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.originalIndex - b.originalIndex;
    });

    const surviving = scored.slice(0, Math.min(SEARCH_BREADTH, scored.length));

    // Expectimax expansion: for each surviving candidate, weighted sum
    // over the 21 dice combos of the opponent's best reply.
    const evaluated = surviving.map((cand) => {
      let expected = 0;
      for (const combo of DICE_COMBOS) {
        const replies = legalTurnPlays(cand.play.resultingBoard, opp, combo.dice);
        let replyScore: number;
        if (replies.length === 0) {
          // Opponent danced — keep the static score from `side`'s POV.
          replyScore = cand.score;
        } else {
          // Opponent picks the reply that MINIMISES `side`'s score —
          // equivalent to maximising their own. Evaluate from `side`'s
          // POV and take the min.
          replyScore = worstReplyForSide(replies, context.side, cand.play.resultingBoard, opp);
        }
        expected += combo.weight * replyScore;
      }
      return { ...cand, expected };
    });

    evaluated.sort((a, b) => {
      if (b.expected !== a.expected) return b.expected - a.expected;
      if (b.score !== a.score) return b.score - a.score;
      return a.originalIndex - b.originalIndex;
    });

    return evaluated[0]!.play;
  }

  shouldOfferDouble(context: AICubeContext): boolean {
    if (!canOfferDouble(context.match, context.side)) return false;
    const p = cubeWinChance(context.board, context.side);
    if (p < OFFER_LOW || p > OFFER_HIGH) return false;
    // Worst-roll adjustment: enumerate the 21 opponent dice combos, find
    // the post-opponent-best-reply `cubeWinChance` for `side`, and take
    // the minimum. If even the worst opponent roll leaves us at or above
    // OFFER_MIN_WORST_ROLL, we offer.
    const opp: Side = context.side === 'white' ? 'black' : 'white';
    const worst = worstRollWinChance(context.board, context.side, opp);
    return worst >= OFFER_MIN_WORST_ROLL;
  }

  shouldAcceptDouble(context: AICubeContext): boolean {
    return cubeWinChance(context.board, context.side) >= TAKE_POINT;
  }
}

/**
 * Compute the minimum `evaluatePosition` score (from `side`'s POV) over
 * the opponent's reply set, optionally pruned to the top
 * {@link OPPONENT_BREADTH} replies by static evaluation.
 *
 * Pruning is by the opponent's OWN best score (= side's worst); we
 * sort by `-evaluatePosition(reply, side)` (descending in opp value =
 * ascending in side value) and keep the first N entries to take the min.
 */
function worstReplyForSide(
  replies: ReadonlyArray<TurnPlay>,
  side: Side,
  _rootBoard: Board,
  _opp: Side
): number {
  if (Number.isFinite(OPPONENT_BREADTH) && replies.length > OPPONENT_BREADTH) {
    // Score all replies, sort ascending by side's score (= descending
    // by opp's score), keep the top N "worst-for-side" candidates, take
    // the min over that.
    const scored = replies.map((r) =>
      evaluatePosition(r.resultingBoard, side, EXPERT_PLUS_WEIGHTS)
    );
    scored.sort((a, b) => a - b);
    return scored[0]!;
  }
  let min = Infinity;
  for (const r of replies) {
    const s = evaluatePosition(r.resultingBoard, side, EXPERT_PLUS_WEIGHTS);
    if (s < min) min = s;
  }
  return min;
}

/**
 * Cube 1-ply worst-roll adjustment: enumerate the 21 opponent dice
 * combos, find the opponent's best reply per combo, return the minimum
 * `cubeWinChance` for `side` over those reply boards.
 *
 * If the opponent dances on a combo, the side's chance is the current
 * board's chance — that's a good outcome we should not penalise.
 */
function worstRollWinChance(board: Board, side: Side, opp: Side): number {
  const base = cubeWinChance(board, side);
  let worst = base;
  for (const combo of DICE_COMBOS) {
    const replies = legalTurnPlays(board, opp, combo.dice);
    if (replies.length === 0) {
      // Dance — side's chance is unchanged.
      if (base < worst) worst = base;
      continue;
    }
    // Opponent picks the reply minimising side's cubeWinChance.
    let comboMin = Infinity;
    for (const r of replies) {
      const c = cubeWinChance(r.resultingBoard, side);
      if (c < comboMin) comboMin = c;
    }
    if (comboMin < worst) worst = comboMin;
  }
  return worst;
}

/** Singleton instance. Stateless — safe to share. */
export const expertPlusStrategy: AIStrategy = new ExpertPlusStrategy();
