/**
 * Pure sound-trigger logic — ADR-0022.
 *
 * Given two consecutive `GameState` snapshots (and an optional
 * "illegal-move-was-attempted" flag), return the list of `SoundId`s to
 * play in order. The trigger function is pure and side-effect-free —
 * playback lives in `AudioEngine`. Splitting it this way means the
 * decision logic is unit-testable without any audio infrastructure.
 *
 * Ordering rules:
 *   1. Move sounds (checker-move, hit, bear-off) come before game-end
 *      sounds (win/loss/gammon/backgammon) — the move that ends the
 *      game still gets its click before the fanfare.
 *   2. Cube events fire on their own transitions; they never overlap
 *      with normal move sounds (a roll can't happen while a cube
 *      offer is pending; an offer can't happen while dice are rolled).
 *   3. The dance sound replaces the dice-roll on a danced turn — when
 *      the human dances, hearing both feels noisy. (When the AI
 *      dances, neither plays — opponent dance is reported visually
 *      via the status message.)
 *   4. A drop that ends the game plays `cube-drop` (and not `loss` /
 *      `win`) — the drop is the distinctive event.
 */

import type { GameState } from '../state/game';
import type { SoundId } from './sounds';
import { DICE_ROLL_VARIANTS } from './sounds';

/** Inputs to {@link computeSoundsToPlay}. */
export interface SoundTriggerInput {
  /** State before the most recent action. */
  readonly prev: GameState;
  /** State after the most recent action. */
  readonly next: GameState;
  /**
   * True iff the user just attempted an illegal `MoveChecker`. This
   * signal isn't recoverable from state alone (the reducer returns
   * the same state on rejection, so prev === next). The wrapped
   * dispatcher in App.tsx already detects this for the status
   * message; we reuse the same signal.
   */
  readonly illegalAttempt?: boolean;
}

/**
 * Variant picker. Defaults to `Math.random`; tests inject a
 * deterministic picker.
 */
export type VariantPicker = (variants: ReadonlyArray<SoundId>) => SoundId;

const defaultPicker: VariantPicker = (variants) => {
  return variants[Math.floor(Math.random() * variants.length)] ?? variants[0]!;
};

/**
 * Compute the list of sounds to play for the prev → next transition.
 *
 * Returns ids in playback order. Empty array means silence.
 */
export function computeSoundsToPlay(
  input: SoundTriggerInput,
  pickVariant: VariantPicker = defaultPicker
): SoundId[] {
  const { prev, next, illegalAttempt } = input;
  const sounds: SoundId[] = [];

  // 1. Illegal move attempt — always fires regardless of state diff.
  if (illegalAttempt) {
    sounds.push('illegal-move');
    return sounds;
  }

  // 2. Dance — the human's turn was just forfeited via a closed-board
  //    dance. The rolled dice DO appear in `previousDice`, but we
  //    suppress the roll sound and play the sad clip instead.
  const justDanced =
    prev.lastTurnDanced !== next.lastTurnDanced &&
    next.lastTurnDanced !== null &&
    next.lastTurnDanced === next.humanSide;
  if (justDanced) {
    sounds.push('dance');
    // No further sounds — dance ends the turn.
    return sounds;
  }

  // 3. Dice rolled — fired when state.dice transitions from null to
  //    set. Skipped when the AI is rolling for its own turn? No — we
  //    want to hear the AI's dice too, otherwise the game feels mute
  //    while it thinks. Skipped on dance: that branch returned above.
  const justRolled = prev.dice === null && next.dice !== null;
  if (justRolled) {
    sounds.push(pickVariant(DICE_ROLL_VARIANTS));
  }

  // 4. Checker move(s) — emitted when turnMoves grows. The reducer
  //    grows it by exactly one entry per MoveChecker dispatch, so we
  //    look at the newest move and decide click + hit + bear-off.
  if (next.turnMoves.length > prev.turnMoves.length) {
    const lastIdx = next.turnMoves.length - 1;
    const lastMove = next.turnMoves[lastIdx]!;
    const lastHit = next.turnHits[lastIdx] === true;
    sounds.push('checker-move');
    if (lastHit) sounds.push('hit');
    if (lastMove.to === 'off') sounds.push('bear-off');
  }

  // 5. Cube events.
  //
  // 5a. Offer made — pendingOffer transitions null → set.
  const offerJustMade = prev.match.pendingOffer === null && next.match.pendingOffer !== null;
  if (offerJustMade) sounds.push('cube-offer');

  // 5b. Cube doubled (take) — cubeValue increased AND we didn't just
  //     make an offer in this transition. Take is a *separate* user
  //     action after the offer, so prev has the pending offer and
  //     next has it cleared with cubeValue doubled.
  const offerJustResolved = prev.match.pendingOffer !== null && next.match.pendingOffer === null;
  const cubeWasDoubled = next.match.cubeValue > prev.match.cubeValue;
  if (offerJustResolved && cubeWasDoubled) {
    sounds.push('cube-take');
  }

  // 6. Game-ended transition. gameResult was null, now not.
  const gameJustEnded = prev.gameResult === null && next.gameResult !== null;
  if (gameJustEnded) {
    // Was the game ended by a cube drop? The reducer logs '(drop)'
    // and the offerer wins — so we can detect a drop precisely via
    // the offerJustResolved + !cubeWasDoubled combo.
    const droppedByThisTurn = offerJustResolved && !cubeWasDoubled;
    if (droppedByThisTurn) {
      // Whoever dropped is the side OPPOSITE the offerer. The offer
      // record is gone from `next` (cleared), but `prev.match.pendingOffer`
      // still has it.
      const offerer = prev.match.pendingOffer!.offeredBy;
      const dropper = offerer === 'white' ? 'black' : 'white';
      const humanDropped = dropper === next.humanSide;
      // cube-drop is the distinctive event for the dropper; for the
      // offerer it's a win, but a polite small win — we play cube-drop
      // for both rather than stacking sounds.
      sounds.push('cube-drop');
      // Suppress win/loss — cube-drop carries the meaning.
      // (When the AI drops, the human still hears the cube-drop
      // descending sweep, which reads as a small reward.)
      void humanDropped;
      return sounds;
    }

    // Match end takes precedence over single-game end when reached.
    const matchJustEnded =
      next.match.score.white >= next.match.target || next.match.score.black >= next.match.target;
    const humanWon = next.gameResult.winner === next.humanSide;
    if (matchJustEnded && humanWon) {
      sounds.push('match-won');
    } else if (humanWon) {
      if (next.gameResult.type === 'backgammon') sounds.push('backgammon');
      else if (next.gameResult.type === 'gammon') sounds.push('gammon');
      else sounds.push('win');
    } else {
      sounds.push('loss');
    }
  }

  return sounds;
}
