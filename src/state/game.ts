/**
 * Gammon turn state — reducer.
 *
 * Sprint 2 scope (delivered):
 *   - Board, side-to-move, current dice, schema version.
 *   - `RollDice` updates the dice via an injected RNG.
 *   - `MoveChecker` moves one checker between two positions.
 *   - `SelectSource`, `ClearSelection`, `NewGame`.
 *
 * Sprint 3 additions:
 *   - **Move legality is enforced** by `rules/moves.ts`. `MoveChecker`
 *     rejects illegal placements as a no-op.
 *   - **Bar-entry priority** is implicit in the rules engine.
 *
 * Sprint 4 additions:
 *   - **Hitting** via `rules/turnPlay#applySingleMove`.
 *   - **Dance forfeit** via `isDanced`. Schema bump v1 -> v2 to add
 *     `lastTurnDanced`.
 *
 * Sprint 5 additions:
 *   - **Game-over detection** via `rules/win#checkGameOver`. Schema
 *     bump v2 -> v3 to add `gameResult`.
 *
 * Sprint 6 additions:
 *   - **Per-turn dice tracking.** A new `diceRemaining: DieValue[]`
 *     field. `RollDice` populates it (4 entries on doubles, 2
 *     otherwise); each successful `MoveChecker` consumes the matching
 *     die value.
 *   - **Turn lifecycle controls.** New actions:
 *     - `EndTurn` (the Done button) — switches `sideToMove`, clears
 *       dice / `diceRemaining` / `turnSnapshots`. Disabled in the UI
 *       until no further legal move exists.
 *     - `UndoMove` — pops the most recent snapshot off
 *       `turnSnapshots`, restoring the prior board and dice-remaining
 *       state.
 *     - `ResetTurn` — reverts to the first snapshot (the rolled
 *       state), discarding everything since.
 *   - **In-flight turn history.** `turnSnapshots: TurnSnapshot[]` —
 *     a stack of `{board, diceRemaining}` snapshots. The first entry
 *     (set by `RollDice`) is the start-of-turn state.
 *   - **AI / human side selection.** `humanSide: Side` and
 *     `aiDifficulty: AIStrategyId` are now part of state. The reducer
 *     rejects human input (`SelectSource`) when `sideToMove !==
 *     humanSide`. `MoveChecker` is shared between human and AI dispatch
 *     paths — the UI layer is responsible for keeping pointer events
 *     off the board on the AI's turn.
 *   - **Schema bump v3 -> v4.** ADR-0007 documents the bump and the
 *     decision to persist in-flight history.
 *
 * Sprint 7 additions:
 *   - **Match play.** A new `match: MatchState` field carrying the
 *     target score, running score, and cube placeholder. After every
 *     game-finishing `MoveChecker`, the reducer folds the resulting
 *     `GameResult` into `match`.
 *   - **Smarter `NewGame`.** When the match is still in progress,
 *     `NewGame` resets only the *board* (and turn state) and starts
 *     the next game in the same match — preserving `match.score`.
 *     When the match is over, `NewGame` resets the full match.
 *   - **`NewMatch`.** Always resets the full match, regardless of
 *     `match.score` / `gameResult`.
 *   - **`SetMatchTarget`.** Sets `match.target` for a fresh match.
 *     Rejected when the match is already in progress (any non-zero
 *     score). ADR-0008 captures the timing rule and the `NewGame`
 *     vs `NewMatch` design choice.
 *   - **Schema bump v4 -> v5.** v4 saves are discarded on load.
 *
 * Sprint 8 additions (this file):
 *   - **Settings persistence.** A new `settings: Settings` field with
 *     `pipCountVisible`, `moveLogVisible`, `soundEnabled`, `theme`.
 *     Toggleable via the `SetSetting` action. Settings survive
 *     `NewGame` and `NewMatch`.
 *   - **Local stats.** A new `stats: Stats` field with per-difficulty
 *     totals. Updated automatically when a game finishes. Reset via
 *     the `ResetStats` action; surfaces in the settings panel.
 *   - **Move log.** A new `moveLog: string[]` field — a list of
 *     standard-notation strings, one per committed turn. Built from
 *     `turnMoves` + `turnHits` at `EndTurn`/`Resign` time using
 *     `rules/notation.ts`. Reset on `NewGame`/`NewMatch`.
 *   - **Previous dice.** A new `previousDice: Dice | null` field —
 *     the most recent dice rolled (preserved across `EndTurn` so the
 *     UI can briefly display the opponent's last roll).
 *   - **Per-turn move tracking.** New `turnMoves: SingleMove[]` and
 *     `turnHits: boolean[]` — parallel arrays tracking the moves
 *     played so far this turn, for notation. Cleared on `EndTurn` /
 *     `ResetTurn`; popped on `UndoMove`.
 *   - **Resign.** A new `Resign` action: ends the current game as a
 *     normal-win for the opposing side (1 point). Folds into the
 *     match score and stats. Logged as `(resign)` in the move log.
 *   - **Schema bump v5 -> v6.** v5 saves are discarded on load.
 *
 * Pure module — no DOM, no React, no localStorage. The RNG is injected
 * by the consumer (the React provider; tests pass a seeded RNG).
 */

import {
  type Board,
  type Position,
  type Side,
  initialBoard,
  isPosition,
  getPoint,
} from '../rules/board';
import {
  type SingleMove,
  dieForMove,
  isLegalMove,
  legalDestinationsFrom,
  legalMoves,
} from '../rules/moves';
import { applySingleMove, legalTurnPlays } from '../rules/turnPlay';
import { notateTurn } from '../rules/notation';
import { type GameResult, checkGameOver } from '../rules/win';
import {
  type MatchState,
  acceptDouble as acceptCubeOffer,
  applyGameResult,
  canOfferDouble,
  dropDouble as dropCubeOffer,
  isMatchOver,
  newMatch,
  nextMatchForNewGame,
  offerDouble as offerCubeDouble,
} from '../rules/match';
import { type Dice, type DieValue, rollDice } from '../dice/dice';
import type { Rng } from '../dice/rng';
import type { AIStrategyId } from '../ai/strategy';
import { type Settings, defaultSettings } from './settings';
import { type Stats, applyGameResultToStats, emptyStats } from './stats';

/**
 * Persistence schema version.
 *
 * Bump whenever the on-disk shape of `GameState` changes. `loadGame` in
 * `state/persistence.ts` returns null on mismatch and the app starts a
 * fresh game.
 *
 * **History**
 *   - v1 (Sprint 2): `{ board, sideToMove, dice, selection }`.
 *   - v2 (Sprint 4): adds `lastTurnDanced`.
 *   - v3 (Sprint 5): adds `gameResult`.
 *   - v4 (Sprint 6): adds `humanSide`, `aiDifficulty`, `diceRemaining`,
 *     `turnSnapshots`. v3 saves are discarded by `loadGame`.
 *   - v5 (Sprint 7): adds `match: MatchState`. v4 saves are discarded.
 *   - v6 (Sprint 8): adds `settings`, `stats`, `moveLog`, `previousDice`,
 *     `turnMoves`, `turnHits`. v5 saves are discarded.
 *   - v7 (Phase 2 — cube slice 1, ADR-0020): widens `MatchState.cubeValue`
 *     to 1/2/4/.../64; adds `cubeOwner`, `pendingOffer`, `isCrawfordGame`,
 *     `postCrawford` to `MatchState`. Adds `Settings.cubeEnabled`. v6
 *     saves are discarded.
 *   - v8 (Phase 3 — speed-play, ADR-0026): adds `Settings.speedPlayEnabled`
 *     (default true). v7 saves are discarded.
 */
export const SCHEMA_VERSION = 8;

/** Default match length (PRD §3.1: "first to 7" is the canonical value). */
export const DEFAULT_MATCH_TARGET = 7;

/**
 * Snapshot taken before each in-turn move so Undo / Reset Turn can
 * restore the prior state. The first snapshot per turn (created by
 * `RollDice`) represents the just-rolled state.
 */
export interface TurnSnapshot {
  readonly board: Board;
  /** Dice values remaining to play at the time of the snapshot. */
  readonly diceRemaining: ReadonlyArray<DieValue>;
}

/** The full in-memory state managed by the reducer. */
export interface GameState {
  readonly schemaVersion: typeof SCHEMA_VERSION;
  readonly board: Board;
  readonly sideToMove: Side;
  /** The dice the active side rolled this turn; null until they roll. */
  readonly dice: Dice | null;
  /**
   * Die values still to be consumed this turn. Empty when all dice
   * have been used (or none can be). Doubles produce four entries;
   * mixed dice produce two.
   */
  readonly diceRemaining: ReadonlyArray<DieValue>;
  /** Selected source for click-and-click input; null when nothing is selected. */
  readonly selection: Position | null;
  /** Side whose previous turn was forfeited via a closed-board dance. */
  readonly lastTurnDanced: Side | null;
  /** Final result of the finished game, or null when in progress. */
  readonly gameResult: GameResult | null;
  /**
   * In-flight turn history. Index 0 is the start-of-turn snapshot
   * (the just-rolled state); subsequent entries are the state at the
   * time of each in-turn move.
   */
  readonly turnSnapshots: ReadonlyArray<TurnSnapshot>;
  /** Which side the human plays (default 'white'). */
  readonly humanSide: Side;
  /** Difficulty level for the AI opponent. */
  readonly aiDifficulty: AIStrategyId;
  /**
   * Match-level state — target score, running score, cube placeholder.
   * Sprint 7 introduces this; ADR-0008 documents the design.
   */
  readonly match: MatchState;
  /**
   * User settings — Sprint 8. Persisted alongside the rest of the
   * state so a single localStorage blob round-trips both gameplay and
   * preferences.
   */
  readonly settings: Settings;
  /**
   * Per-difficulty stats — Sprint 8. Updated automatically when a
   * game finishes. Survives `NewGame` / `NewMatch`; reset via
   * `ResetStats`.
   */
  readonly stats: Stats;
  /**
   * Standard-notation strings for every committed turn this game.
   * Sprint 8 — populated by `EndTurn` / `Resign`. Cleared on
   * `NewGame` / `NewMatch`.
   */
  readonly moveLog: ReadonlyArray<string>;
  /**
   * The most recent dice rolled, preserved across `EndTurn` so the
   * UI can briefly display the opponent's last roll. Sprint 8.
   */
  readonly previousDice: Dice | null;
  /**
   * Moves played so far this turn, in turn-order. Sprint 8 — used
   * to build the notation string at `EndTurn` time. Parallel to
   * `turnHits`. Cleared on `EndTurn` / `ResetTurn`; popped on
   * `UndoMove`.
   */
  readonly turnMoves: ReadonlyArray<SingleMove>;
  /**
   * Hit booleans parallel to `turnMoves`. `true` iff the
   * corresponding move sent an opposing checker to the bar.
   */
  readonly turnHits: ReadonlyArray<boolean>;
}

/** Default starting state for a fresh game (and a fresh match). */
export function initialGameState(): GameState {
  return {
    schemaVersion: SCHEMA_VERSION,
    board: initialBoard(),
    sideToMove: 'white',
    dice: null,
    diceRemaining: [],
    selection: null,
    lastTurnDanced: null,
    gameResult: null,
    turnSnapshots: [],
    humanSide: 'white',
    aiDifficulty: 'intermediate',
    match: newMatch(DEFAULT_MATCH_TARGET),
    settings: defaultSettings(),
    stats: emptyStats(),
    moveLog: [],
    previousDice: null,
    turnMoves: [],
    turnHits: [],
  };
}

/** All actions the reducer accepts. */
export type GameAction =
  | { type: 'RollDice' }
  | { type: 'MoveChecker'; from: Position; to: Position }
  | { type: 'SelectSource'; position: Position }
  | { type: 'ClearSelection' }
  | { type: 'SpeedPlayTap'; position: Position }
  | { type: 'FlipDice' }
  | { type: 'EndTurn' }
  | { type: 'UndoMove' }
  | { type: 'ResetTurn' }
  | { type: 'SetHumanSide'; side: Side }
  | { type: 'SetAIDifficulty'; difficulty: AIStrategyId }
  | { type: 'SetMatchTarget'; target: number }
  | { type: 'NewGame' }
  | { type: 'NewMatch' }
  | { type: 'SetSetting'; key: keyof Settings; value: Settings[keyof Settings] }
  | { type: 'ResetStats' }
  | { type: 'Resign' }
  | { type: 'OfferDouble' }
  | { type: 'AcceptDouble' }
  | { type: 'DropDouble' };

/**
 * Reduce one action. Pure — the RNG is the only side-channel and is
 * passed in explicitly so tests are deterministic.
 */
export function reduce(state: GameState, action: GameAction, rng: Rng): GameState {
  switch (action.type) {
    case 'RollDice': {
      if (state.gameResult !== null) return state;
      // No re-rolling mid-turn: if dice are already set, reject.
      if (state.dice !== null) return state;
      // Cube slice 1: a pending double must be resolved before any roll.
      if (state.match.pendingOffer !== null) return state;
      const dice = rollDice(rng);
      // 2026-06-07: dance no longer auto-passes the turn — the player
      // wants to see the dice they rolled before handing back. The
      // standard "no legal moves" path (canExtendTurn === false →
      // dice tray shows the End-turn affordance → tap to pass) takes
      // over. The (no play) notation entry and `lastTurnDanced` are
      // now set by EndTurn when no moves were played.
      const diceRemaining = expandDiceToArray(dice);
      const startSnapshot: TurnSnapshot = {
        board: state.board,
        diceRemaining,
      };
      // 2026-05-11 UX polish: when the rolling side has checkers on
      // the bar, auto-select 'bar' as the move source. Bar-entry is
      // the only legal move while a side has any checker on the bar,
      // so this saves the user a redundant tap. Applied uniformly
      // regardless of human/AI; the AI dispatches MoveChecker directly
      // and ignores selection, so this is purely a human-side UX win.
      const autoSelect: Position | null = state.board.bar[state.sideToMove] > 0 ? 'bar' : null;
      return {
        ...state,
        dice,
        diceRemaining,
        selection: autoSelect,
        lastTurnDanced: null,
        turnSnapshots: [startSnapshot],
        turnMoves: [],
        turnHits: [],
      };
    }

    case 'MoveChecker': {
      if (state.gameResult !== null) return state;
      return reduceMove(state, action.from, action.to);
    }

    case 'SelectSource': {
      if (state.gameResult !== null) return state;
      // Selection is a human-input concept; reject when it isn't the
      // human's turn.
      if (state.sideToMove !== state.humanSide) return state;
      const { position } = action;
      if (!isPosition(position)) return state;
      if (state.selection === position) {
        return { ...state, selection: null };
      }
      if (!sideHasCheckerAt(state, position)) return state;
      return { ...state, selection: position };
    }

    case 'ClearSelection': {
      if (state.selection === null) return state;
      return { ...state, selection: null };
    }

    case 'SpeedPlayTap': {
      // ADR-0026: tap a position and commit a single-die move using
      // the left (next) die. If the left die has no legal destination
      // from this source, fall back to the right die. If neither
      // works, no-op (caller may play an invalid cue).
      if (state.gameResult !== null) return state;
      if (state.sideToMove !== state.humanSide) return state;
      if (state.dice === null) return state;
      if (state.diceRemaining.length === 0) return state;
      const { position } = action;
      if (!isPosition(position)) return state;

      // Clear any drag-induced selection so reduceMove's "illegal but
      // selection set" branch doesn't trip.
      const cleared = state.selection === null ? state : { ...state, selection: null };

      // 2026-06-07: when the side has checkers on the bar, bar-entry
      // is the only legal move. A tap on a non-bar column means "enter
      // here" — pick whichever remaining die makes bar -> column
      // legal. This matches the classic-mode behavior where 'bar' is
      // auto-selected on roll and tapping a column commits the entry.
      const onBar = state.board.bar[state.sideToMove] > 0;
      if (onBar && position !== 'bar') {
        const die = dieForMove(state.board, state.sideToMove, state.diceRemaining, 'bar', position);
        if (die === null) return state;
        return reduceMove(cleared, 'bar', position);
      }

      if (!sideHasCheckerAt(state, position)) return state;

      const tryDie = (d: DieValue): Position | null => {
        const dests = legalDestinationsFrom(state.board, state.sideToMove, [d], position);
        return dests.length > 0 ? dests[0]!.to : null;
      };

      const left = state.diceRemaining[0]!;
      let to = tryDie(left);
      if (to === null && state.diceRemaining.length >= 2) {
        const right = state.diceRemaining[1]!;
        if (right !== left) to = tryDie(right);
      }
      if (to === null) return state;
      return reduceMove(cleared, position, to);
    }

    case 'FlipDice': {
      // ADR-0026: swap the next two dice so the right die becomes the
      // "left" one. No snapshot — a flip changes no board state and
      // is reversible by a second flip. No-op when fewer than two
      // dice remain or when the two next dice are equal (doubles).
      if (state.gameResult !== null) return state;
      if (state.sideToMove !== state.humanSide) return state;
      if (state.dice === null) return state;
      if (state.diceRemaining.length < 2) return state;
      const [a, b, ...rest] = state.diceRemaining;
      if (a === b) return state;
      const nextDice = [b as DieValue, a as DieValue, ...rest];
      return { ...state, diceRemaining: nextDice };
    }

    case 'EndTurn': {
      if (state.gameResult !== null) return state;
      if (state.dice === null) return state;
      // Only allow ending the turn when no further legal play exists.
      if (canExtendTurn(state)) return state;
      // Sprint 8: append the just-played turn to the move log and
      // promote `dice` to `previousDice` so the UI can show the
      // opponent's last roll briefly.
      const entry = notateTurn(state.turnMoves, state.sideToMove, state.turnHits);
      // 2026-06-07: a turn that ended with no moves played is a
      // dance. `notateTurn([])` already produces `(no play)`; here
      // we surface the dance via `lastTurnDanced` so the turn
      // indicator can show the italicised "danced — turn forfeit"
      // line on the next side's view.
      const danced = state.turnMoves.length === 0 ? state.sideToMove : null;
      return {
        ...state,
        dice: null,
        diceRemaining: [],
        selection: null,
        turnSnapshots: [],
        sideToMove: state.sideToMove === 'white' ? 'black' : 'white',
        lastTurnDanced: danced,
        previousDice: state.dice,
        turnMoves: [],
        turnHits: [],
        moveLog: [...state.moveLog, entry],
      };
    }

    case 'UndoMove': {
      if (state.gameResult !== null) return state;
      // Need at least the start-of-turn snapshot AND one in-turn move
      // (i.e. `turnSnapshots.length >= 2`) to undo.
      if (state.turnSnapshots.length < 2) return state;
      const snapshots = state.turnSnapshots.slice(0, -1);
      const last = snapshots[snapshots.length - 1]!;
      return {
        ...state,
        board: last.board,
        diceRemaining: last.diceRemaining,
        selection: null,
        turnSnapshots: snapshots,
        turnMoves: state.turnMoves.slice(0, -1),
        turnHits: state.turnHits.slice(0, -1),
        // Undo cannot restore a finished game (we guarded above), but
        // explicitly reset gameResult to null in case a hit re-opened
        // a previously won position. Defensive.
        gameResult: null,
      };
    }

    case 'ResetTurn': {
      if (state.gameResult !== null) return state;
      if (state.turnSnapshots.length === 0) return state;
      const start = state.turnSnapshots[0]!;
      return {
        ...state,
        board: start.board,
        diceRemaining: start.diceRemaining,
        selection: null,
        turnSnapshots: [start],
        turnMoves: [],
        turnHits: [],
        gameResult: null,
      };
    }

    case 'SetHumanSide': {
      if (state.gameResult !== null) return state;
      if (action.side !== 'white' && action.side !== 'black') return state;
      return { ...state, humanSide: action.side };
    }

    case 'SetAIDifficulty': {
      if (
        action.difficulty !== 'beginner' &&
        action.difficulty !== 'intermediate' &&
        action.difficulty !== 'expert' &&
        action.difficulty !== 'expert-plus'
      ) {
        return state;
      }
      return { ...state, aiDifficulty: action.difficulty };
    }

    case 'SetMatchTarget': {
      // Sprint 7 / ADR-0008: only valid when no game in the current
      // match has finished yet (score is 0-0 on both sides). Mid-match
      // changes are silently rejected so the running score doesn't
      // become inconsistent with the new target.
      if (state.match.score.white !== 0 || state.match.score.black !== 0) return state;
      // Defensive: target must be a finite integer >= 1. The pure
      // `newMatch` helper clamps invalid input; we mirror that here so
      // both paths agree.
      if (!Number.isFinite(action.target) || action.target < 1) return state;
      const next = Math.floor(action.target);
      if (next === state.match.target) return state;
      return {
        ...state,
        match: { ...state.match, target: next },
      };
    }

    case 'NewGame': {
      // Sprint 7 / ADR-0008: smart `NewGame`.
      //   - Match in progress -> reset board + turn state, preserve
      //     `match.score` and `match.target`.
      //   - Match over -> start a fresh match (same as `NewMatch`).
      // Settings (humanSide, aiDifficulty), persistent settings, and
      // stats survive in both branches. The move log resets per game.
      const matchOver = isMatchOver(state.match);
      const nextMatch = matchOver ? newMatch(state.match.target) : nextMatchForNewGame(state.match);
      return {
        ...initialGameState(),
        humanSide: state.humanSide,
        aiDifficulty: state.aiDifficulty,
        match: nextMatch,
        settings: state.settings,
        stats: state.stats,
      };
    }

    case 'NewMatch': {
      // Always reset both the board and the match score. The match
      // target carries over (it was set before the match started).
      // Persistent settings and stats survive.
      return {
        ...initialGameState(),
        humanSide: state.humanSide,
        aiDifficulty: state.aiDifficulty,
        match: newMatch(state.match.target),
        settings: state.settings,
        stats: state.stats,
      };
    }

    case 'SetSetting': {
      // Defensive: only apply when the value matches the field's
      // expected primitive type. Theme is a literal string union;
      // the others are booleans.
      const { key, value } = action;
      if (key === 'theme') {
        if (
          value !== 'traditional' &&
          value !== 'high-contrast' &&
          value !== 'modern' &&
          value !== 'dark'
        ) {
          return state;
        }
        return { ...state, settings: { ...state.settings, theme: value } };
      }
      if (typeof value !== 'boolean') return state;
      return {
        ...state,
        settings: { ...state.settings, [key]: value } as Settings,
      };
    }

    case 'ResetStats': {
      return { ...state, stats: emptyStats() };
    }

    case 'Resign': {
      // Sprint 8: a Resign treats the current side-to-move's opponent
      // as having won a normal game (1 point). Folds into the match
      // and stats. A resign while it's the AI's turn is treated the
      // same way (the human resigns regardless of whose dice are on
      // the table).
      if (state.gameResult !== null) return state;
      const winner: Side = state.humanSide === 'white' ? 'black' : 'white';
      const loser: Side = state.humanSide;
      const result: GameResult = {
        winner,
        loser,
        type: 'normal',
        points: 1,
      };
      const nextMatch = applyGameResult(state.match, result);
      const nextStats = applyGameResultToStats(
        state.stats,
        result,
        state.humanSide,
        state.aiDifficulty
      );
      // Logged as `(resign)` in the move log. We don't try to flush
      // a partial-turn notation entry first — the resign supersedes
      // the in-flight turn, so the resign line is what the player
      // sees.
      return {
        ...state,
        gameResult: result,
        // Clear in-flight turn state so the UI doesn't render stale
        // dice / selection after the game is locked.
        dice: null,
        diceRemaining: [],
        selection: null,
        turnSnapshots: [],
        turnMoves: [],
        turnHits: [],
        match: nextMatch,
        stats: nextStats,
        moveLog: [...state.moveLog, '(resign)'],
      };
    }

    case 'OfferDouble': {
      // Offer a double on behalf of `sideToMove`. The Double action
      // happens at the START of the side's turn, before rolling.
      if (state.gameResult !== null) return state;
      if (!state.settings.cubeEnabled) return state;
      if (state.dice !== null) return state;
      if (!canOfferDouble(state.match, state.sideToMove)) return state;
      return {
        ...state,
        match: offerCubeDouble(state.match, state.sideToMove),
      };
    }

    case 'AcceptDouble': {
      // Recipient accepts. Cube doubles and transfers to recipient.
      // The offerer (still `sideToMove`) gets to roll next.
      if (state.gameResult !== null) return state;
      if (state.match.pendingOffer === null) return state;
      return {
        ...state,
        match: acceptCubeOffer(state.match),
      };
    }

    case 'DropDouble': {
      // Recipient drops. Offerer wins the current stake (1 point ×
      // pre-offer cubeValue, applied via applyGameResult).
      if (state.gameResult !== null) return state;
      if (state.match.pendingOffer === null) return state;
      const { match: clearedMatch, result } = dropCubeOffer(state.match);
      const nextMatch = applyGameResult(clearedMatch, result);
      const nextStats = applyGameResultToStats(
        state.stats,
        result,
        state.humanSide,
        state.aiDifficulty
      );
      return {
        ...state,
        gameResult: result,
        dice: null,
        diceRemaining: [],
        selection: null,
        turnSnapshots: [],
        turnMoves: [],
        turnHits: [],
        match: nextMatch,
        stats: nextStats,
        moveLog: [...state.moveLog, '(drop)'],
      };
    }

    default: {
      // Exhaustiveness guard. For well-typed callers this branch is
      // unreachable — `action` narrows to `never` here. It exists so a
      // malformed action arriving at runtime (a typo, a future refactor,
      // or a rehydrated/foreign dispatch) is a safe no-op instead of
      // returning `undefined` and corrupting state.
      const _exhaustive: never = action;
      void _exhaustive;
      return state;
    }
  }
}

/**
 * Apply a `MoveChecker` action body. Shared by both the human and AI
 * dispatch paths; the AI hook in `src/ui/GameProvider.tsx` dispatches
 * `MoveChecker` actions in sequence to play out a full chosen turn-
 * play.
 */
function reduceMove(state: GameState, from: Position, to: Position): GameState {
  if (!isPosition(from) || !isPosition(to)) return state;
  if (!sideHasCheckerAt(state, from)) return state;
  if (state.diceRemaining.length === 0) return state;
  if (!isLegalMove(state.board, state.sideToMove, state.diceRemaining, from, to)) {
    if (state.selection === null) return state;
    return { ...state, selection: null };
  }
  const die = dieForLegalMove(state, from, to);
  if (die === null) return state;
  const move: SingleMove = { from, to, die };
  const { board, hit } = applySingleMove(state.board, move, state.sideToMove);
  // Consume one matching die.
  const consumedIdx = state.diceRemaining.indexOf(die);
  const nextDice =
    consumedIdx === -1
      ? state.diceRemaining.slice()
      : state.diceRemaining
          .slice(0, consumedIdx)
          .concat(state.diceRemaining.slice(consumedIdx + 1));
  const nextSnapshot: TurnSnapshot = { board, diceRemaining: nextDice };
  const nextSnapshots = [...state.turnSnapshots, nextSnapshot];
  const gameResult = checkGameOver(board);
  // Sprint 7: fold the finished game into the match score. Done in
  // the same reducer step (rather than as a follow-up action) so the
  // single state transition that ends a game is atomic — there is no
  // window in which `gameResult !== null` but `match.score` is stale.
  const nextMatch = gameResult ? applyGameResult(state.match, gameResult) : state.match;
  // Sprint 8: track moves/hits for notation; flush the move-log
  // entry on the same atomic step that ends a game (so the final
  // turn appears in the log even though `EndTurn` is never
  // dispatched after a game-finishing move).
  const nextTurnMoves = [...state.turnMoves, move];
  const nextTurnHits = [...state.turnHits, hit];
  let nextMoveLog: ReadonlyArray<string> = state.moveLog;
  let nextStats = state.stats;
  let nextPreviousDice = state.previousDice;
  if (gameResult) {
    const entry = notateTurn(nextTurnMoves, state.sideToMove, nextTurnHits);
    nextMoveLog = [...state.moveLog, entry];
    nextStats = applyGameResultToStats(
      state.stats,
      gameResult,
      state.humanSide,
      state.aiDifficulty
    );
    if (state.dice !== null) nextPreviousDice = state.dice;
  }
  // 2026-05-11 UX polish: if the side-to-move still has checkers on
  // the bar after this move, keep 'bar' selected — the only legal
  // next move is bar-entry again. Saves a tap when entering multiple
  // checkers off the bar.
  const stillOnBar = board.bar[state.sideToMove] > 0;
  return {
    ...state,
    board,
    diceRemaining: nextDice,
    selection: stillOnBar && !gameResult ? 'bar' : null,
    lastTurnDanced: null,
    gameResult,
    turnSnapshots: nextSnapshots,
    match: nextMatch,
    turnMoves: gameResult ? [] : nextTurnMoves,
    turnHits: gameResult ? [] : nextTurnHits,
    moveLog: nextMoveLog,
    stats: nextStats,
    previousDice: nextPreviousDice,
  };
}

/**
 * True iff there is a legal single-die move available right now —
 * i.e. the player can extend their partial turn-play with at least
 * one more die. Used by `EndTurn` to gate the Done button.
 */
export function canExtendTurn(state: GameState): boolean {
  if (state.dice === null) return false;
  if (state.diceRemaining.length === 0) return false;
  return legalMoves(state.board, state.sideToMove, state.diceRemaining).length > 0;
}

/** The die value used by a `(from -> to)` move. Null when no legal die exists. */
function dieForLegalMove(state: GameState, from: Position, to: Position): DieValue | null {
  if (state.diceRemaining.length === 0) return null;
  const seen: number[] = [];
  for (const d of state.diceRemaining) {
    if (!seen.includes(d)) seen.push(d);
  }
  for (const d of seen) {
    if (isLegalMove(state.board, state.sideToMove, [d], from, to)) {
      return d as DieValue;
    }
  }
  return null;
}

/** Side-to-move owns at least one checker on `position`. */
export function sideHasCheckerAt(state: GameState, position: Position): boolean {
  const side = state.sideToMove;
  if (position === 'bar') return state.board.bar[side] > 0;
  if (position === 'off') return state.board.off[side] > 0;
  const p = getPoint(state.board, position);
  return p.count > 0 && p.side === side;
}

/**
 * The currently remaining die values, derived from a `Dice | null`.
 *
 * Sprint 6 changed the canonical source-of-truth to `state.diceRemaining`
 * (which is consumed move-by-move). This helper is preserved for
 * existing UI call sites that pass `state.dice` and expect the
 * legacy "all dice always available" behaviour. New call sites should
 * read `state.diceRemaining` directly.
 */
export function remainingDieValues(dice: Dice | null): number[] {
  if (dice === null) return [];
  if (dice.d1 === dice.d2) {
    return [dice.d1, dice.d1, dice.d1, dice.d1];
  }
  return [dice.d1, dice.d2];
}

/**
 * True iff at least one legal turn-play remains from the current
 * state. Stronger than `canExtendTurn` because it runs the full
 * turn-play search (must-use-max-dice, forced-higher-die). Used by
 * tests; not currently called from the reducer.
 */
export function hasLegalPlayFromCurrent(state: GameState): boolean {
  if (state.dice === null) return false;
  if (state.diceRemaining.length === 0) return false;
  const dice = reconstructDice(state.diceRemaining);
  if (dice === null) return false;
  return legalTurnPlays(state.board, state.sideToMove, dice).length > 0;
}

function reconstructDice(remaining: ReadonlyArray<DieValue>): Dice | null {
  if (remaining.length === 0) return null;
  const first = remaining[0]!;
  if (remaining.every((d) => d === first)) {
    return { d1: first, d2: first };
  }
  if (remaining.length >= 2) {
    return { d1: remaining[0]!, d2: remaining[1]! };
  }
  return null;
}

/** Expand `Dice` to its full play-plan (4 entries on doubles, 2 otherwise). */
function expandDiceToArray(dice: Dice): DieValue[] {
  if (dice.d1 === dice.d2) return [dice.d1, dice.d1, dice.d1, dice.d1];
  return [dice.d1, dice.d2];
}
