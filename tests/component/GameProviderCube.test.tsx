/**
 * GameProvider cube driver — integration tests (ADR-0021).
 *
 * These wire the actual strategy implementations through the
 * GameProvider's two cube effects:
 *   - The "AI is the recipient" effect: human dispatches OfferDouble,
 *     the AI strategy decides Take vs Drop.
 *   - The "AI is the offerer" effect: at the start of the AI's turn,
 *     the strategy may dispatch OfferDouble before rolling.
 *
 * We use the actual rules engine + strategies (not mocks) and assert
 * on the resulting game state. `aiMoveDelayMs=0` synchronises the AI
 * driver so we don't have to await timers.
 */

import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { GameProvider, useGameState } from '../../src/ui/GameProvider';
import { seededRng } from '../../src/dice/rng';
import { initialGameState, type GameState } from '../../src/state/game';
import { emptyBoard, placeChecker } from '../../src/rules/board';
import type { StorageLike } from '../../src/state/persistence';
import type { ReactElement } from 'react';
import type { PointIndex } from '../../src/rules/board';

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

function StateProbe({ onState }: { readonly onState: (s: GameState) => void }): ReactElement {
  const s = useGameState();
  onState(s);
  return <></>;
}

function renderWith(initial: GameState): { latest: () => GameState } {
  let latest: GameState = initial;
  render(
    <GameProvider
      rng={seededRng(0)}
      storage={new MemoryStorage()}
      initialState={initial}
      aiMoveDelayMs={0}
    >
      <StateProbe onState={(s) => (latest = s)} />
    </GameProvider>
  );
  return { latest: () => latest };
}

/** White on `wp`×`wn`, black on `bp`×`bn`, rest borne off — a pure race. */
function exactRace(
  wp: PointIndex,
  wn: number,
  bp: PointIndex,
  bn: number
): ReturnType<typeof initialGameState>['board'] {
  let b = emptyBoard();
  for (let i = 0; i < wn; i++) b = placeChecker(b, 'white', wp);
  for (let i = 0; i < 15 - wn; i++) b = placeChecker(b, 'white', 'off');
  for (let i = 0; i < bn; i++) b = placeChecker(b, 'black', bp);
  for (let i = 0; i < 15 - bn; i++) b = placeChecker(b, 'black', 'off');
  return b;
}

describe('GameProvider cube driver — AI as recipient', () => {
  it('intermediate AI accepts a double in a balanced position', () => {
    const base = initialGameState();
    const initial: GameState = {
      ...base,
      settings: { ...base.settings, cubeEnabled: true },
      aiDifficulty: 'intermediate',
      match: {
        ...base.match,
        pendingOffer: { offeredBy: 'white' as const, proposedValue: 2 as const },
      },
    };
    const { latest } = renderWith(initial);
    const s = latest();
    expect(s.match.pendingOffer).toBeNull();
    expect(s.match.cubeValue).toBe(2);
    expect(s.match.cubeOwner).toBe('black');
  });

  it('intermediate AI drops a double in a clearly losing position', () => {
    // AI is black, in a crushing deficit: white 30 pips, black 90 pips.
    // Black chance ≈ 1 / (1 + e^(60/15)) ≈ 0.018 — below the 25% take.
    const base = initialGameState();
    const initial: GameState = {
      ...base,
      board: exactRace(6, 5, 19, 15),
      settings: { ...base.settings, cubeEnabled: true },
      aiDifficulty: 'intermediate',
      match: {
        ...base.match,
        pendingOffer: { offeredBy: 'white' as const, proposedValue: 2 as const },
      },
    };
    const { latest } = renderWith(initial);
    const s = latest();
    // Drop ends the game; white wins 1 × pre-offer cubeValue (1) = 1 point.
    expect(s.gameResult?.winner).toBe('white');
    expect(s.match.score.white).toBe(1);
    expect(s.match.pendingOffer).toBeNull();
  });
});

describe('GameProvider cube driver — AI as offerer', () => {
  it('intermediate AI offers a double when ahead within the doubling window', () => {
    // AI (black) is comfortably ahead: white 72 pips (12×6), black 60 (10×6).
    // Black chance ≈ logistic(12/15) ≈ 0.69 — in [0.60, 0.75].
    const base = initialGameState();
    const initial: GameState = {
      ...base,
      board: exactRace(6, 12, 19, 10),
      sideToMove: 'black',
      humanSide: 'white',
      dice: null,
      diceRemaining: [],
      turnSnapshots: [],
      settings: { ...base.settings, cubeEnabled: true },
      aiDifficulty: 'intermediate',
    };
    const { latest } = renderWith(initial);
    const s = latest();
    expect(s.match.pendingOffer).not.toBeNull();
    expect(s.match.pendingOffer?.offeredBy).toBe('black');
    expect(s.match.pendingOffer?.proposedValue).toBe(2);
  });

  it('intermediate AI does NOT offer at the start of a fresh game (~50% chance)', () => {
    // From initial position, the AI's chance is ~50% — below the 60%
    // threshold. It should roll instead of offering.
    const base = initialGameState();
    const initial: GameState = {
      ...base,
      sideToMove: 'black',
      humanSide: 'white',
      settings: { ...base.settings, cubeEnabled: true },
      aiDifficulty: 'intermediate',
    };
    const { latest } = renderWith(initial);
    const s = latest();
    // No offer was made. (The AI then proceeds to roll + play its
    // turn via the per-move setTimeout chain in `GameProvider`; that
    // chain is asynchronous even at aiMoveDelayMs=0, so we don't
    // assert on sideToMove here — just on the cube decision.)
    expect(s.match.pendingOffer).toBeNull();
  });

  it('beginner AI never offers, even from a winning position', () => {
    const base = initialGameState();
    const initial: GameState = {
      ...base,
      board: exactRace(6, 12, 19, 10), // black 69% chance
      sideToMove: 'black',
      humanSide: 'white',
      dice: null,
      diceRemaining: [],
      turnSnapshots: [],
      settings: { ...base.settings, cubeEnabled: true },
      aiDifficulty: 'beginner',
    };
    const { latest } = renderWith(initial);
    const s = latest();
    expect(s.match.pendingOffer).toBeNull();
  });

  it('expert AI offers slightly earlier than intermediate (~58% chance)', () => {
    // For BLACK to be ahead by 6 pips: white higher pip count.
    // exactRace(6, 11, 19, 10) → white 66 (11×6), black 60 (10×6).
    // Black chance ≈ logistic(6/15) ≈ 0.598. Above expert's 55%
    // threshold, below intermediate's 60% — so expert offers, but
    // intermediate would not.
    const base = initialGameState();
    const initial: GameState = {
      ...base,
      board: exactRace(6, 11, 19, 10),
      sideToMove: 'black',
      humanSide: 'white',
      dice: null,
      diceRemaining: [],
      turnSnapshots: [],
      settings: { ...base.settings, cubeEnabled: true },
      aiDifficulty: 'expert',
    };
    const { latest } = renderWith(initial);
    const s = latest();
    expect(s.match.pendingOffer?.offeredBy).toBe('black');
  });
});
