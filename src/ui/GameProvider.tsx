import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactElement,
  type ReactNode,
} from 'react';
import { type GameAction, type GameState, initialGameState, reduce } from '../state/game';
import { cryptoRng, type Rng } from '../dice/rng';
import { type StorageLike, loadGame, saveGame } from '../state/persistence';
import { legalTurnPlays } from '../rules/turnPlay';
import { strategyById } from '../ai';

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

const GameContext = createContext<GameContextValue | null>(null);

interface GameProviderProps {
  readonly children: ReactNode;
  /** RNG override (tests). */
  readonly rng?: Rng;
  /** Storage override (tests). */
  readonly storage?: StorageLike | null;
  /** Initial state override (tests / e2e fixtures). */
  readonly initialState?: GameState;
  /**
   * Per-AI-move delay in milliseconds. Defaults to 250 ms in the
   * browser; tests pass `0` to flush moves synchronously.
   */
  readonly aiMoveDelayMs?: number;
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
  aiMoveDelayMs = 250,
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
  // Sprint 6: AI turn driver.
  //
  // When `sideToMove !== humanSide` AND the game isn't over:
  //   - If there are no dice, dispatch `RollDice`.
  //   - Otherwise, run the AI strategy to pick a turn-play and play
  //     out its moves one by one (via `MoveChecker`), then `EndTurn`.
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
  // ------------------------------------------------------------------
  const aiInFlightRef = useRef<boolean>(false);
  useEffect(() => {
    if (aiInFlightRef.current) return;
    if (state.gameResult !== null) return;
    if (state.sideToMove === state.humanSide) return;
    aiInFlightRef.current = true;

    let cancelled = false;
    const timers: Array<ReturnType<typeof setTimeout>> = [];

    // 1. Roll dice if not yet rolled. Yield to let the reducer apply
    //    before we re-enter and read the new state.
    if (state.dice === null) {
      dispatch({ type: 'RollDice' });
      aiInFlightRef.current = false;
      return;
    }
    // 2. If the AI has no legal play, just end the turn.
    const plays = legalTurnPlays(state.board, state.sideToMove, state.dice);
    if (plays.length === 0) {
      dispatch({ type: 'EndTurn' });
      aiInFlightRef.current = false;
      return;
    }
    // 3. Run the strategy.
    const strategy = strategyById(state.aiDifficulty);
    const chosen = strategy.chooseTurnPlay(plays, {
      board: state.board,
      side: state.sideToMove,
      dice: state.dice,
      rng: rngRef.current,
    });
    // 4. Dispatch each move on a timer so the human can see the play.
    //    With aiMoveDelayMs === 0 we still go through `setTimeout(0)`
    //    so all dispatches happen in the same microtask order — the
    //    React batching is consistent and ref-guard cleanup fires
    //    only after the last dispatch.
    chosen.moves.forEach((move, i) => {
      const delay = aiMoveDelayMs * (i + 1);
      const t = setTimeout(() => {
        if (cancelled) return;
        dispatch({ type: 'MoveChecker', from: move.from, to: move.to });
        // After the last move, end the turn.
        if (i === chosen.moves.length - 1) {
          // Schedule EndTurn slightly after the final move so the
          // reducer applies it on a separate tick (avoids batching
          // surprises in React 19 dev mode).
          const t2 = setTimeout(() => {
            if (cancelled) return;
            dispatch({ type: 'EndTurn' });
            aiInFlightRef.current = false;
          }, aiMoveDelayMs);
          timers.push(t2);
        }
      }, delay);
      timers.push(t);
    });
    // Edge case: chosen.moves can be empty (the strategy chose the
    // "play nothing" option when no moves can extend a partial play).
    // We handled the "no plays at all" case above, but defensive:
    if (chosen.moves.length === 0) {
      dispatch({ type: 'EndTurn' });
      aiInFlightRef.current = false;
    }

    return () => {
      cancelled = true;
      for (const t of timers) clearTimeout(t);
      aiInFlightRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    state.sideToMove,
    state.dice,
    state.humanSide,
    state.gameResult,
    state.aiDifficulty,
    aiMoveDelayMs,
    // state.board intentionally NOT in deps — it changes after every
    // dispatched move within the same effect run, which would queue
    // up another concurrent run-loop and double-dispatch. The
    // aiInFlightRef guard already prevents re-entry; the effect
    // re-fires when the AI's turn actually starts (sideToMove or dice
    // change).
  ]);

  const value = useMemo<GameContextValue>(() => ({ state, dispatch }), [state]);

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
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
