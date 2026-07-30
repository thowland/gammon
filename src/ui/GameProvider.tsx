import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { type GameAction, type GameState, initialGameState, reduce } from '../state/game';
import { cryptoRng, type Rng } from '../dice/rng';
import { type StorageLike, loadGame, saveGame } from '../state/persistence';
import { canOfferDouble } from '../rules/match';
import { legalTurnPlays } from '../rules/turnPlay';
import { strategyById } from '../ai';
import { AIPreviewContext, type AIPreview } from './AIPreviewContext';

/**
 * Context value: state + dispatch.
 *
 * Split into separate state/dispatch contexts would let consumers
 * subscribe more granularly, but this codebase is small enough that one
 * context with a memoised value is fine. Re-render scope can be
 * tightened in Sprint 9 if profiling demands it.
 */
interface GameContextValue {
  readonly state: GameState;
  readonly dispatch: (action: GameAction) => void;
}

/**
 * Exported so AppShell can re-provide the context with a wrapped
 * dispatch (used to detect illegal-move attempts and surface them
 * via the header status message — ADR-0016).
 */
export const GameContext = createContext<GameContextValue | null>(null);

interface GameProviderProps {
  readonly children: ReactNode;
  /** RNG override (tests). */
  readonly rng?: Rng;
  /** Storage override (tests). */
  readonly storage?: StorageLike | null;
  /** Initial state override (tests / e2e fixtures). */
  readonly initialState?: GameState;
  /**
   * Total per-AI-move cycle time in milliseconds (FLASH + SLIDE + HOLD).
   * Defaults to 1200 ms in the browser; tests pass `0` to flush moves
   * synchronously. At the default, the internal split is approximately
   * FLASH 257 / SLIDE 600 / HOLD 343, derived by linear scaling from the
   * reference ratios (150 / 350 / 200 at a 700 ms cycle); scales linearly
   * to zero when this prop is zero. ADR-0013.
   */
  readonly aiMoveDelayMs?: number;
}

/**
 * AI per-move cycle phase durations. The phase ratios are anchored at a
 * 700 ms reference cycle (FLASH 150 / SLIDE 350 / HOLD 200 — see ADR-0013)
 * and scaled linearly to whatever total the caller passes via
 * `aiMoveDelayMs`. At 0 every phase is 0 and the cycle resolves in a
 * single tick (preserving the tests' synchronous-flush expectation,
 * ADR-0007 §8 / ADR-0013). The default total was bumped from 700 ms to
 * 1200 ms after playtesting feedback that AI moves were still hard to
 * track at 700.
 */
const DEFAULT_AI_MOVE_DELAY_MS = 1200;
const REFERENCE_AI_MOVE_DELAY_MS = 700;
const REFERENCE_FLASH_MS = 150;
const REFERENCE_HOLD_MS = 200;
const REFERENCE_SLIDE_MS = REFERENCE_AI_MOVE_DELAY_MS - REFERENCE_FLASH_MS - REFERENCE_HOLD_MS;

/**
 * How many times the AI-turn watchdog (below) will try to self-heal a
 * stalled turn before giving up and logging. A stall requires an
 * engine/dispatch inconsistency that shouldn't occur; the cap exists so
 * that if one ever does, we never spin indefinitely.
 */
const MAX_AI_RECOVERY_ATTEMPTS = 3;

interface PerMovePhases {
  readonly flashMs: number;
  readonly slideMs: number;
  readonly holdMs: number;
}

function phasesForTotalDelay(totalMs: number): PerMovePhases {
  if (totalMs <= 0) {
    return { flashMs: 0, slideMs: 0, holdMs: 0 };
  }
  const ratio = totalMs / REFERENCE_AI_MOVE_DELAY_MS;
  return {
    flashMs: Math.round(REFERENCE_FLASH_MS * ratio),
    slideMs: Math.round(REFERENCE_SLIDE_MS * ratio),
    holdMs: Math.round(REFERENCE_HOLD_MS * ratio),
  };
}

function getDefaultStorage(): StorageLike | null {
  // We deliberately don't reference `window` directly so the same code
  // runs in jsdom and in environments where `localStorage` is missing.
  const ls = (globalThis as { localStorage?: StorageLike }).localStorage;
  return ls ?? null;
}

export function GameProvider({
  children,
  rng,
  storage,
  initialState,
  aiMoveDelayMs = DEFAULT_AI_MOVE_DELAY_MS,
}: GameProviderProps): ReactElement {
  const effectiveRng = rng ?? cryptoRng;
  const effectiveStorage = storage === undefined ? getDefaultStorage() : storage;

  // Keep the RNG reference stable for the reducer wrapper without
  // re-instantiating the reducer when it changes.
  const rngRef = useRef<Rng>(effectiveRng);
  rngRef.current = effectiveRng;

  const init = useCallback((): GameState => {
    if (initialState) return initialState;
    if (effectiveStorage) {
      const loaded = loadGame(effectiveStorage);
      if (loaded) return loaded;
    }
    return initialGameState();
  }, [initialState, effectiveStorage]);

  const [state, dispatch] = useReducer(
    (s: GameState, a: GameAction): GameState => reduce(s, a, rngRef.current),
    undefined,
    init
  );

  // Save after every state change. The schema version is bumped on
  // load mismatch (see `persistence.ts`).
  useEffect(() => {
    if (effectiveStorage) {
      try {
        saveGame(state, effectiveStorage);
      } catch {
        // Quota errors etc. are non-fatal in Sprint 2.
      }
    }
  }, [state, effectiveStorage]);

  // ------------------------------------------------------------------
  // AI turn driver. (Sprint 6, restructured ADR-0013.)
  //
  // When `sideToMove !== humanSide` AND the game isn't over:
  //   - If there are no dice, dispatch `RollDice`.
  //   - Otherwise, run the AI strategy to pick a turn-play and play it
  //     out one move at a time, with a FLASH / SLIDE / HOLD cycle per
  //     move so the human can track each checker:
  //
  //         setAIPreview({ kind: 'source', from, to })
  //         wait FLASH_MS                                  -- ~150 ms
  //         dispatch MoveChecker(from, to)                 -- triggers slide
  //         wait SLIDE_MS                                  -- ~600 ms
  //         setAIPreview({ kind: 'destination', from, to })
  //         wait HOLD_MS                                   -- ~343 ms
  //
  //     After the last move, clear the preview and dispatch `EndTurn`.
  //     Total per-move cycle: ~257 + ~600 + ~343 = 1200 ms (default).
  //
  // The strategy uses the same injected `Rng` as the dice subsystem.
  // The "AI cannot cheat" invariant is preserved structurally:
  //   - the strategy receives `legalPlays` already enumerated by the
  //     rules engine (so it can only choose from legal moves);
  //   - the strategy returns ONE TurnPlay; the hook dispatches each of
  //     its `moves` through the same `MoveChecker` reducer path the
  //     human uses (no rules-engine bypass);
  //   - the strategy has no access to the RNG used to roll the dice
  //     because dice are rolled BEFORE the strategy sees the board.
  //
  // The hook uses a guard ref to ensure each AI turn is processed
  // exactly once even if the effect re-runs from an unrelated state
  // change.
  //
  // Cleanup: every scheduled `setTimeout` is collected in `timers` and
  // cleared on effect teardown (unmount, dep change, or normal end of
  // the AI turn). The `cancelled` flag short-circuits any timer that
  // fires between teardown and the OS clearing it.
  // ------------------------------------------------------------------
  const aiInFlightRef = useRef<boolean>(false);
  const [aiPreview, setAIPreview] = useState<AIPreview | null>(null);
  // AI-turn watchdog (see the driver effect below). `recoveryTick` is a
  // re-entry signal: bumping it re-runs the driver from the current
  // state to un-stick a stalled turn. `aiRecoveryAttemptsRef` bounds how
  // many times we'll try before giving up; it resets at the start of
  // each human turn (i.e. once per completed AI turn).
  const [recoveryTick, setRecoveryTick] = useState(0);
  const aiRecoveryAttemptsRef = useRef<number>(0);

  // ADR-0021 cube slice 2: when there's a pending offer addressed to
  // the AI, route the decision through the strategy. (When the AI
  // offered the human, the human responds via the DoubleOfferDialog;
  // this effect is a no-op in that direction.)
  useEffect(() => {
    const offer = state.match.pendingOffer;
    if (offer === null) return;
    if (state.gameResult !== null) return;
    // We only respond when the OFFERER is the human — i.e. the AI is
    // the recipient. Otherwise the human dialog handles it.
    if (offer.offeredBy !== state.humanSide) return;
    const aiSide: 'white' | 'black' = state.humanSide === 'white' ? 'black' : 'white';
    const strategy = strategyById(state.aiDifficulty);
    const accept = strategy.shouldAcceptDouble({
      board: state.board,
      side: aiSide,
      match: state.match,
      rng: rngRef.current,
    });
    dispatch({ type: accept ? 'AcceptDouble' : 'DropDouble' });
  }, [state.match, state.board, state.gameResult, state.humanSide, state.aiDifficulty]);

  useEffect(() => {
    if (aiInFlightRef.current) return;
    if (state.gameResult !== null) return;
    if (state.sideToMove === state.humanSide) {
      // Back on the human's turn — the previous AI turn completed, so
      // reset the watchdog's recovery budget for the next one.
      aiRecoveryAttemptsRef.current = 0;
      return;
    }
    // A pending offer must be resolved before the AI's normal driver
    // runs. The offer-response effect above handles AI-recipient
    // offers; AI-offered offers wait for the human dialog.
    if (state.match.pendingOffer !== null) return;
    aiInFlightRef.current = true;

    let cancelled = false;
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    const schedule = (fn: () => void, ms: number): void => {
      // setTimeout with a 0 ms delay still defers to a fresh task tick,
      // which keeps phase ordering consistent under aiMoveDelayMs === 0
      // (tests rely on the AI turn completing in a tick without
      // interleaving against unrelated React work).
      const t = setTimeout(() => {
        if (cancelled) return;
        fn();
      }, ms);
      timers.push(t);
    };

    // 1. Cube decision (ADR-0021): before rolling, consider offering
    //    a double. Only when the cube is enabled, the AI may legally
    //    offer, and the strategy says yes. If we offer, return — the
    //    reducer blocks RollDice while pendingOffer is set; the human
    //    responds via DoubleOfferDialog, and on resolution this effect
    //    re-fires and proceeds to roll.
    if (
      state.dice === null &&
      state.settings.cubeEnabled &&
      canOfferDouble(state.match, state.sideToMove)
    ) {
      const strategy = strategyById(state.aiDifficulty);
      const offer = strategy.shouldOfferDouble({
        board: state.board,
        side: state.sideToMove,
        match: state.match,
        rng: rngRef.current,
      });
      if (offer) {
        dispatch({ type: 'OfferDouble' });
        aiInFlightRef.current = false;
        return;
      }
    }
    // 2. Roll dice if not yet rolled. Yield to let the reducer apply
    //    before we re-enter and read the new state.
    if (state.dice === null) {
      dispatch({ type: 'RollDice' });
      aiInFlightRef.current = false;
      return;
    }
    // 3. If the AI has no legal play, just end the turn.
    const plays = legalTurnPlays(state.board, state.sideToMove, state.dice);
    if (plays.length === 0) {
      dispatch({ type: 'EndTurn' });
      aiInFlightRef.current = false;
      return;
    }
    // 4. Run the strategy.
    const strategy = strategyById(state.aiDifficulty);
    const chosen = strategy.chooseTurnPlay(plays, {
      board: state.board,
      side: state.sideToMove,
      dice: state.dice,
      rng: rngRef.current,
    });
    // Defensive: TurnPlay enumeration always returns at least one
    // play above; defensive zero-moves paths short-circuit here.
    if (chosen.moves.length === 0) {
      dispatch({ type: 'EndTurn' });
      aiInFlightRef.current = false;
      return;
    }
    // 4. Run the per-move FLASH / SLIDE / HOLD cycle for each move.
    const phases = phasesForTotalDelay(aiMoveDelayMs);
    let cursorMs = 0;
    chosen.moves.forEach((move, i) => {
      const isLast = i === chosen.moves.length - 1;
      // Phase A: source flash. Schedule at the running cursor, then
      // bump the cursor by the flash duration before scheduling the
      // dispatch.
      schedule(() => {
        setAIPreview({ kind: 'source', position: move.from, from: move.from, to: move.to });
      }, cursorMs);
      cursorMs += phases.flashMs;
      // Phase B: dispatch MoveChecker — the slide animation runs in
      // CSS over phases.slideMs. Pre-emptively swap the preview to the
      // destination cue at the *end* of the slide (next phase).
      schedule(() => {
        dispatch({ type: 'MoveChecker', from: move.from, to: move.to });
      }, cursorMs);
      cursorMs += phases.slideMs;
      // Phase C: destination hold.
      schedule(() => {
        setAIPreview({
          kind: 'destination',
          position: move.to,
          from: move.from,
          to: move.to,
        });
      }, cursorMs);
      cursorMs += phases.holdMs;
      if (isLast) {
        schedule(() => {
          setAIPreview(null);
          dispatch({ type: 'EndTurn' });
          aiInFlightRef.current = false;
        }, cursorMs);
      }
    });

    // Watchdog. On the happy path, the final EndTurn above flips
    // `sideToMove`, this effect re-runs, and its cleanup clears every
    // timer — including this one — before the margin elapses, so the
    // watchdog never fires. It only survives when the turn did NOT
    // advance (a dropped dispatch, or a transition that left the AI to
    // move with dice still on the table). In that case we re-enter the
    // driver from the current state so the AI can finish or pass instead
    // of stalling forever. Gated to real (non-zero) timing so the
    // synchronous-flush tests are unaffected.
    if (aiMoveDelayMs > 0) {
      const watchdogAt = cursorMs + Math.max(2000, aiMoveDelayMs * 2);
      schedule(() => {
        setAIPreview(null);
        aiInFlightRef.current = false;
        if (aiRecoveryAttemptsRef.current >= MAX_AI_RECOVERY_ATTEMPTS) {
          console.error(
            '[gammon] AI turn failed to complete after recovery attempts; stopping to avoid a spin.'
          );
          return;
        }
        aiRecoveryAttemptsRef.current += 1;
        setRecoveryTick((n) => n + 1);
      }, watchdogAt);
    }

    return () => {
      cancelled = true;
      for (const t of timers) clearTimeout(t);
      // Clearing the preview on cleanup avoids a stale flash if the
      // effect tears down mid-cycle (e.g. unmount or NewGame reset).
      setAIPreview(null);
      aiInFlightRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    state.sideToMove,
    state.dice,
    state.humanSide,
    state.gameResult,
    state.aiDifficulty,
    // ADR-0021: the cube path needs to re-fire when a pending offer
    // clears (human accepted / dropped the AI's double, or the AI
    // resolved a human offer) so the AI proceeds to roll.
    state.match.pendingOffer,
    state.settings.cubeEnabled,
    aiMoveDelayMs,
    // Watchdog re-entry signal: bumping this re-runs the driver from the
    // current state to recover a stalled AI turn (see the watchdog above).
    recoveryTick,
    // state.board intentionally NOT in deps — it changes after every
    // dispatched move within the same effect run, which would queue
    // up another concurrent run-loop and double-dispatch. The
    // aiInFlightRef guard already prevents re-entry; the effect
    // re-fires when the AI's turn actually starts (sideToMove or dice
    // change).
  ]);

  const value = useMemo<GameContextValue>(() => ({ state, dispatch }), [state]);

  return (
    <GameContext.Provider value={value}>
      <AIPreviewContext.Provider value={aiPreview}>{children}</AIPreviewContext.Provider>
    </GameContext.Provider>
  );
}

/** Read the current game state. Throws when used outside a `GameProvider`. */
export function useGameState(): GameState {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGameState must be used within a GameProvider');
  return ctx.state;
}

/** Dispatch a `GameAction`. Throws when used outside a `GameProvider`. */
export function useGameDispatch(): (action: GameAction) => void {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGameDispatch must be used within a GameProvider');
  return ctx.dispatch;
}
