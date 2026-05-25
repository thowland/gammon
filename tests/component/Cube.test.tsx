import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameProvider } from '../../src/ui/GameProvider';
import { Cube, cubeYForOwner } from '../../src/ui/Cube';
import { diceTrayHitRect } from '../../src/ui/DiceTray';
import { seededRng } from '../../src/dice/rng';
import { initialGameState, type GameState } from '../../src/state/game';
import type { CubeOwner, CubeValue } from '../../src/rules/match';
import type { StorageLike } from '../../src/state/persistence';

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

function renderCube(
  cube: { value: CubeValue; owner: CubeOwner; pending: boolean },
  stateOverrides: Partial<GameState> = {}
) {
  const base = initialGameState();
  const initial: GameState = {
    ...base,
    ...stateOverrides,
    settings: { ...base.settings, ...(stateOverrides.settings ?? {}) },
    match: {
      ...base.match,
      cubeValue: cube.value,
      cubeOwner: cube.owner,
      pendingOffer: cube.pending
        ? { offeredBy: 'white' as const, proposedValue: 2 as const }
        : null,
      ...(stateOverrides.match ?? {}),
    },
  };
  return render(
    <GameProvider
      rng={seededRng(0)}
      storage={new MemoryStorage()}
      initialState={initial}
      aiMoveDelayMs={0}
    >
      <svg>
        <Cube value={cube.value} owner={cube.owner} pending={cube.pending} />
      </svg>
    </GameProvider>
  );
}

describe('Cube glyph (ADR-0020)', () => {
  it('renders the cube value as text', () => {
    renderCube({ value: 4, owner: 'center', pending: false });
    const cube = screen.getByTestId('cube');
    expect(cube.getAttribute('data-cube-value')).toBe('4');
    expect(cube.textContent).toContain('4');
  });

  it('records owner and pending state via data attributes', () => {
    renderCube({ value: 2, owner: 'white', pending: true });
    const cube = screen.getByTestId('cube');
    expect(cube.getAttribute('data-cube-owner')).toBe('white');
    expect(cube.getAttribute('data-cube-pending')).toBe('true');
  });

  it('is not offerable when the cube setting is off', () => {
    renderCube({ value: 1, owner: 'center', pending: false });
    expect(screen.getByTestId('cube').getAttribute('data-cube-offerable')).toBe('false');
  });

  it('is offerable on the human turn with cube enabled', () => {
    renderCube(
      { value: 1, owner: 'center', pending: false },
      { settings: { ...initialGameState().settings, cubeEnabled: true } }
    );
    expect(screen.getByTestId('cube').getAttribute('data-cube-offerable')).toBe('true');
  });

  it('tapping an offerable cube dispatches OfferDouble (no longer offerable after)', () => {
    renderCube(
      { value: 1, owner: 'center', pending: false },
      { settings: { ...initialGameState().settings, cubeEnabled: true } }
    );
    expect(screen.getByTestId('cube').getAttribute('data-cube-offerable')).toBe('true');
    fireEvent.pointerDown(screen.getByTestId('cube'));
    // Once an offer is pending, canOfferDouble is false → cube no longer offerable.
    expect(screen.getByTestId('cube').getAttribute('data-cube-offerable')).toBe('false');
  });
});

describe('Cube layout regression: never overlaps the dice tray', () => {
  // Bug filed 2026-05-25: the centered cube and the dice tray were
  // both pinned to the bar's vertical centre, so they painted on top
  // of each other on every fresh game (cube at value 1, dice newly
  // rolled). The cube now places itself relative to `diceTrayHitRect`
  // so the constraint is enforced in code; this test pins it.
  const CUBE_SIZE = 44;
  const owners: ReadonlyArray<CubeOwner> = ['center', 'white', 'black'];

  for (const owner of owners) {
    it(`owner=${owner} — cube rect does not intersect the dice tray rect`, () => {
      const y = cubeYForOwner(owner);
      const dice = diceTrayHitRect();
      const cubeBottom = y + CUBE_SIZE;
      const cubeTop = y;
      const overlaps = cubeBottom > dice.y && cubeTop < dice.y + dice.height;
      expect(overlaps).toBe(false);
    });
  }
});
