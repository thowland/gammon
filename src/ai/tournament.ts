/**
 * Headless engine-vs-engine match driver for tournament analysis.
 *
 * This module is the non-UI counterpart to the reducer in
 * `src/state/game.ts`. The reducer drives the React app; this module
 * drives a batch of matches between two `AIStrategy` instances with no
 * React, no `localStorage`, no DOM, and no IO. Both consume the same
 * rules-engine primitives (`legalTurnPlays`, `applySingleMove`,
 * `checkGameOver`, the `match.ts` cube/score helpers) so the harness's
 * notion of "a legal game" cannot drift from the app's.
 *
 * The AI-cannot-cheat invariant is preserved structurally:
 *   - Strategies receive only the public `AIStrategyContext` /
 *     `AICubeContext` they receive in the app — they never see the dice
 *     RNG or future rolls.
 *   - The dice RNG and the strategy RNG are kept separate so a
 *     strategy's tie-break randomness does not perturb the dice
 *     sequence (and so a given dice seed reproduces the same rolls
 *     regardless of which strategies played).
 *
 * Pure module — no DOM, no React, no `localStorage`.
 */

import { type Board, type Side, initialBoard } from '../rules/board';
import { applySingleMove, isDanced, legalTurnPlays } from '../rules/turnPlay';
import { type GameResult, checkGameOver } from '../rules/win';
import {
  type MatchState,
  acceptDouble,
  applyGameResult,
  canOfferDouble,
  dropDouble,
  isMatchOver,
  matchWinner,
  newMatch,
  nextMatchForNewGame,
  offerDouble,
} from '../rules/match';
import { type Dice, rollDice } from '../dice/dice';
import type { Rng } from '../dice/rng';
import type { AIStrategy } from './strategy';

/** Hard cap on half-turns per game. A backgammon game past ~400 half-turns
 *  is almost certainly stuck (a degenerate loop in evaluator preferences,
 *  not a real game). We treat any such game as a draw and end the match
 *  early. In practice this fires < 1% of games even with weak engines. */
export const DEFAULT_MAX_HALF_TURNS_PER_GAME = 400;

/** Hard cap on games per match. Real matches to 5 almost never exceed ~10
 *  games; 50 is wildly generous and is just a runaway guard. */
export const DEFAULT_MAX_GAMES_PER_MATCH = 50;

export interface MatchOutcome {
  /** Winner of the match, or null if the runaway guard fired. */
  readonly winner: Side | null;
  /** Final running match score at match-end. */
  readonly finalScore: { readonly white: number; readonly black: number };
  /** Number of games played (including any drawn final game). */
  readonly gamesPlayed: number;
  /** Sum of half-turns across all games. */
  readonly totalHalfTurns: number;
  /** Per-game outcomes for callers that want finer-grained stats. */
  readonly games: ReadonlyArray<GameOutcome>;
}

export interface GameOutcome {
  /** Game result as produced by the rules engine (gammon type & base points). */
  readonly result: GameResult | null;
  /** Half-turns the game took. */
  readonly halfTurns: number;
  /** Cube value at game-end (relevant for points awarded = result.points * cube). */
  readonly cubeAtEnd: number;
  /** True iff the game ended because the runaway guard fired. */
  readonly aborted: boolean;
}

export interface PlayMatchOptions {
  readonly maxHalfTurnsPerGame?: number;
  readonly maxGamesPerMatch?: number;
}

/**
 * Play a single match between two strategies up to `target` points.
 *
 * `whiteStrat` plays the White side, `blackStrat` plays the Black side
 * for the entire match. The caller controls seat assignment between
 * matches (typical pattern: alternate seats every match to remove any
 * seat bias).
 *
 * `diceRng` produces the dice stream. `strategyRng` is forwarded into
 * the strategies' tie-break logic. Keep them separate so cycling
 * strategies through seats does not perturb the dice sequence.
 */
export function playMatch(
  whiteStrat: AIStrategy,
  blackStrat: AIStrategy,
  target: number,
  diceRng: Rng,
  strategyRng: Rng,
  options: PlayMatchOptions = {}
): MatchOutcome {
  const maxHalfTurns = options.maxHalfTurnsPerGame ?? DEFAULT_MAX_HALF_TURNS_PER_GAME;
  const maxGames = options.maxGamesPerMatch ?? DEFAULT_MAX_GAMES_PER_MATCH;

  let match: MatchState = newMatch(target);
  const games: GameOutcome[] = [];
  let totalHalfTurns = 0;

  // Alternate first-to-move between games to mirror real backgammon
  // (where the first roll of the next game is the prior winner's
  // privilege in some conventions, or determined by an opening roll in
  // others). Either convention works for our purposes — what matters is
  // that the harness is consistent and unbiased over many games. We use
  // a simple alternation that is independent of who won.
  let firstToMove: Side = 'white';

  while (!isMatchOver(match) && games.length < maxGames) {
    const game = playGame(
      whiteStrat,
      blackStrat,
      match,
      firstToMove,
      diceRng,
      strategyRng,
      maxHalfTurns
    );
    games.push(game);
    totalHalfTurns += game.halfTurns;

    if (game.aborted || game.result === null) {
      // Treat as a draw and stop the match; the runaway guard catches
      // pathological loops. Match winner becomes whoever was ahead.
      break;
    }

    match = applyGameResult(match, game.result);
    if (isMatchOver(match)) break;
    match = nextMatchForNewGame(match);
    firstToMove = firstToMove === 'white' ? 'black' : 'white';
  }

  return {
    winner: matchWinner(match),
    finalScore: match.score,
    gamesPlayed: games.length,
    totalHalfTurns,
    games,
  };
}

/**
 * Play one game starting from the initial board with the supplied
 * `match` state (which carries cube + Crawford status). Returns the
 * game result and statistics. Does NOT fold the result into the match
 * — the caller (`playMatch`) does that.
 *
 * Cube protocol per turn (in order):
 *   1. If a pending offer is outstanding directed at side-to-move, the
 *      side decides accept/drop via its `shouldAcceptDouble`. Drop ends
 *      the game immediately.
 *   2. Else, side-to-move may offer a double via `shouldOfferDouble`.
 *      If offered, the opponent immediately accept/drops (same call).
 *      A drop ends the game immediately; an accept updates the cube
 *      and play continues.
 *   3. Roll dice. If danced, switch sides.
 *   4. Else enumerate legal turn-plays, ask strategy to choose, apply
 *      moves, check game-over.
 */
export function playGame(
  whiteStrat: AIStrategy,
  blackStrat: AIStrategy,
  initialMatch: MatchState,
  firstToMove: Side,
  diceRng: Rng,
  strategyRng: Rng,
  maxHalfTurns: number = DEFAULT_MAX_HALF_TURNS_PER_GAME
): GameOutcome {
  let board: Board = initialBoard();
  let match: MatchState = initialMatch;
  let sideToMove: Side = firstToMove;
  let halfTurns = 0;

  const stratFor = (side: Side): AIStrategy => (side === 'white' ? whiteStrat : blackStrat);

  for (let i = 0; i < maxHalfTurns; i++) {
    // Step 1: side-to-move considers offering a double (only when no
    // pending offer exists; pending offers are resolved synchronously
    // below so they never persist across turns in this driver).
    if (canOfferDouble(match, sideToMove)) {
      const offerer = stratFor(sideToMove);
      const wantOffer = offerer.shouldOfferDouble({
        board,
        side: sideToMove,
        match,
        rng: strategyRng,
      });
      if (wantOffer) {
        // Place offer, then immediately resolve via opponent.
        match = offerDouble(match, sideToMove);
        const opponentSide: Side = sideToMove === 'white' ? 'black' : 'white';
        const opponent = stratFor(opponentSide);
        const accept = opponent.shouldAcceptDouble({
          board,
          side: opponentSide,
          match,
          rng: strategyRng,
        });
        if (!accept) {
          // Drop: offerer wins the current cube stake (1 point at
          // pre-offer cube value).
          const { result } = dropDouble(match);
          return {
            result,
            halfTurns,
            cubeAtEnd: match.cubeValue,
            aborted: false,
          };
        }
        match = acceptDouble(match);
        // Cube has doubled and ownership has transferred. Play
        // continues; same side (offerer) still moves.
      }
    }

    // Step 2: roll dice.
    const dice: Dice = rollDice(diceRng);

    // Step 3: dance check (closed-board entry failure).
    if (isDanced(board, sideToMove, dice)) {
      sideToMove = sideToMove === 'white' ? 'black' : 'white';
      halfTurns++;
      continue;
    }

    // Step 4: enumerate plays and choose one.
    const plays = legalTurnPlays(board, sideToMove, dice);
    if (plays.length > 0) {
      const chosen = stratFor(sideToMove).chooseTurnPlay(plays, {
        board,
        side: sideToMove,
        dice,
        rng: strategyRng,
      });
      for (const move of chosen.moves) {
        board = applySingleMove(board, move, sideToMove).board;
      }
    }

    halfTurns++;

    const result = checkGameOver(board);
    if (result !== null) {
      return {
        result,
        halfTurns,
        cubeAtEnd: match.cubeValue,
        aborted: false,
      };
    }

    sideToMove = sideToMove === 'white' ? 'black' : 'white';
  }

  // Runaway guard fired.
  return {
    result: null,
    halfTurns: maxHalfTurns,
    cubeAtEnd: match.cubeValue,
    aborted: true,
  };
}
