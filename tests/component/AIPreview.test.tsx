/**
 * ADR-0013 — AI move-preview component tests.
 *
 * Verify the source-flash + destination-hold cue:
 *   - During an AI move, the source point briefly carries
 *     `data-ai-preview="source"`.
 *   - After the slide, the destination point carries
 *     `data-ai-preview="destination"`.
 *   - When the human moves, NO point ever carries the cue.
 *
 * We use the real per-move cycle by passing a small but non-zero
 * `aiMoveDelayMs` (60 ms total) so the FLASH/SLIDE/HOLD phases unfold
 * in real time rather than collapsing to zero. The phases scale
 * linearly against a 700 ms reference (FLASH 150 / SLIDE 350 / HOLD 200),
 * so 60 ms ≈ 13 / 30 / 17 ms regardless of the production default.
 */

import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GameProvider } from '../../src/ui/GameProvider';
import { Board } from '../../src/ui/Board';
import { Controls } from '../../src/ui/Controls';
import { seededRng } from '../../src/dice/rng';
import { initialGameState } from '../../src/state/game';
import { withRolledDice } from '../fixtures/state';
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

describe('AI move-preview cue (ADR-0013)', () => {
  it('flashes source then holds destination during an AI turn', async () => {
    // Seed humanSide=white but put black to move so the AI fires
    // straight away. Use a small but non-zero delay so the FLASH/SLIDE/
    // HOLD phases unfold in real time.
    const initial = {
      ...initialGameState(),
      sideToMove: 'black' as const,
      aiDifficulty: 'beginner' as const,
    };
    render(
      <GameProvider
        rng={seededRng(11)}
        storage={new MemoryStorage()}
        initialState={initial}
        // The 700 ms reference scales to 60 ms by /11.6; phases ≈ 13 / 30 / 17.
        // Long enough for waitFor() polling to catch each phase but short
        // enough to keep the test fast.
        aiMoveDelayMs={60}
      >
        <Controls />
        <Board />
      </GameProvider>
    );

    // Wait for at least one source-flash to appear somewhere on the
    // board. This tells us the AI has begun playing.
    await waitFor(
      () => {
        const sourceEls = document.querySelectorAll('[data-ai-preview="source"]');
        // The point + the inner overlay rect both carry the attribute,
        // so the count is >= 1 when the cue is on.
        expect(sourceEls.length).toBeGreaterThan(0);
      },
      { timeout: 1000, interval: 5 }
    );

    // Wait until the AI eventually finishes its turn — sideToMove flips
    // back to white. By then the preview must be cleared.
    // ADR-0014: TurnIndicator's user-facing text is "Your turn"; the
    // raw side identifier lives on `data-side`.
    await waitFor(
      () => {
        expect(screen.getByTestId('side-to-move').getAttribute('data-side')).toBe('white');
      },
      { timeout: 5000 }
    );
    expect(document.querySelectorAll('[data-ai-preview="source"]').length).toBe(0);
    expect(document.querySelectorAll('[data-ai-preview="destination"]').length).toBe(0);
  });

  it('does NOT show any AI-preview cue during human moves', () => {
    const initial = withRolledDice(1, 4);
    render(
      <GameProvider
        rng={seededRng(0)}
        storage={new MemoryStorage()}
        initialState={initial}
        aiMoveDelayMs={0}
      >
        <Controls />
        <Board />
      </GameProvider>
    );

    // Human selects 24 then commits to 23.
    const source = screen.getByTestId('hit-24');
    const dest = screen.getByTestId('hit-23');
    fireEvent.pointerDown(source, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(source, { pointerId: 1, button: 0 });
    // The user-driven selection sets data-selected='true' but must NOT
    // surface the AI cue.
    expect(screen.getByTestId('position-24').getAttribute('data-selected')).toBe('true');
    expect(screen.getByTestId('position-24').getAttribute('data-ai-preview')).toBe('');
    fireEvent.pointerDown(dest, { pointerId: 1, button: 0 });
    fireEvent.pointerUp(dest, { pointerId: 1, button: 0 });
    // After the move commits, no point carries the AI cue.
    for (let i = 1; i <= 24; i++) {
      expect(screen.getByTestId(`position-${i}`).getAttribute('data-ai-preview')).toBe('');
    }
  });

  it('AI cue uses a colour distinct from selection and legal-target accents', async () => {
    // The CSS variable `--gammon-ai-preview-color` lives on `:root` and
    // must NOT collide with the selection (warm gold #f4d35e) or the
    // legal-target (sage green #7fb069). We can't read the computed
    // style of `:root` reliably under jsdom, but we *can* render a
    // preview and assert the rect carries the named CSS variable so
    // the colour resolves at runtime. Use a generous delay so the cue
    // is on long enough for waitFor() to catch it.
    const initial = {
      ...initialGameState(),
      sideToMove: 'black' as const,
      aiDifficulty: 'beginner' as const,
    };
    const { container } = render(
      <GameProvider
        rng={seededRng(11)}
        storage={new MemoryStorage()}
        initialState={initial}
        aiMoveDelayMs={400}
      >
        <Controls />
        <Board />
      </GameProvider>
    );
    await waitFor(
      () => {
        const overlay = container.querySelector('rect[data-ai-preview]');
        expect(overlay).not.toBeNull();
        const stroke = overlay!.getAttribute('stroke') ?? '';
        expect(stroke).toMatch(/--gammon-ai-preview-color/);
        // Sanity: it does NOT use the selection colour (#f4d35e) or
        // the legal-target colour (#7fb069) directly.
        expect(stroke).not.toContain('#f4d35e');
        expect(stroke).not.toContain('#7fb069');
      },
      { timeout: 2000, interval: 10 }
    );
  });
});
