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
  /**
   * RNG override (tests). Defaults to {@link cryptoRng} which uses
   * `crypto.getRandomValues`.
   */
  readonly rng?: Rng;
  /**
   * Storage override (tests, SSR, or environments without
   * `localStorage`). Defaults to `globalThis.localStorage` when present,
   * otherwise persistence is silently skipped.
   */
  readonly storage?: StorageLike | null;
  /**
   * Initial state override (tests / e2e fixtures). When provided, skips
   * the persistence load.
   */
  readonly initialState?: GameState;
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

  // useReducer's lazy-init form runs `init()` exactly once.
  const [state, dispatch] = useReducer(
    (s: GameState, a: GameAction): GameState => reduce(s, a, rngRef.current),
    undefined,
    init
  );

  // Save after every state change. Cheap (a few hundred bytes of JSON)
  // and matches the PRD spec ("save after every committed turn"). In
  // Sprint 2 every reduce step is a "commit" since there's no
  // mid-turn undo yet.
  useEffect(() => {
    if (effectiveStorage) {
      try {
        saveGame(state, effectiveStorage);
      } catch {
        // Quota errors etc. are non-fatal in Sprint 2; Sprint 8 will
        // surface a user-visible warning if needed.
      }
    }
  }, [state, effectiveStorage]);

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
