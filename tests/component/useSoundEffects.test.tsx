/**
 * `useSoundEffects` integration tests.
 *
 * Verifies the hook wires {@link computeSoundsToPlay} to the AudioEngine
 * and respects the `soundEnabled` setting. We pass a recording mock
 * engine so we don't touch real audio APIs (jsdom doesn't ship Web
 * Audio anyway).
 */

import { describe, expect, it } from 'vitest';
import { act, render } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { useSoundEffects } from '../../src/ui/useSoundEffects';
import type { AudioEngine } from '../../src/audio/AudioEngine';
import type { SoundId } from '../../src/audio/sounds';
import { initialGameState, type GameState } from '../../src/state/game';

/** Initial state with sound enabled (default settings have it off). */
function withSound(): GameState {
  const s = initialGameState();
  return { ...s, settings: { ...s.settings, soundEnabled: true } };
}

class RecordingEngine implements AudioEngine {
  played: SoundId[] = [];
  muted = false;
  preloaded = false;
  async preload(): Promise<void> {
    this.preloaded = true;
  }
  play(id: SoundId): void {
    if (this.muted) return;
    this.played.push(id);
  }
  setMuted(muted: boolean): void {
    this.muted = muted;
  }
}

function Harness({
  initial,
  engine,
  illegalAttemptTickInitial = 0,
  registerSetters,
}: {
  readonly initial: GameState;
  readonly engine: AudioEngine;
  readonly illegalAttemptTickInitial?: number;
  readonly registerSetters: (setState: (s: GameState) => void, bumpIllegal: () => void) => void;
}): ReactElement {
  const [state, setState] = useState<GameState>(initial);
  const [tick, setTick] = useState<number>(illegalAttemptTickInitial);
  registerSetters(setState, () => setTick((n) => n + 1));
  useSoundEffects(state, tick, { engineOverride: engine });
  return <></>;
}

function renderHarness(initial: GameState) {
  const engine = new RecordingEngine();
  let setStateRef: (s: GameState) => void = () => {};
  let bumpIllegalRef: () => void = () => {};
  render(
    <Harness
      initial={initial}
      engine={engine}
      registerSetters={(s, b) => {
        setStateRef = s;
        bumpIllegalRef = b;
      }}
    />
  );
  return {
    engine,
    setState: (s: GameState) => act(() => setStateRef(s)),
    bumpIllegal: () => act(() => bumpIllegalRef()),
  };
}

describe('useSoundEffects', () => {
  it('preloads the engine on mount', async () => {
    const initial = withSound();
    const { engine } = renderHarness(initial);
    expect((engine as RecordingEngine).preloaded).toBe(true);
  });

  it('plays a dice-roll variant when dice transitions null → set', () => {
    const initial = withSound();
    const { engine, setState } = renderHarness(initial);
    setState({ ...initial, dice: { d1: 3, d2: 5 } });
    expect((engine as RecordingEngine).played[0]?.startsWith('dice-roll-')).toBe(true);
  });

  it('plays illegal-move when the illegal counter bumps', () => {
    const initial = withSound();
    const { engine, bumpIllegal } = renderHarness(initial);
    bumpIllegal();
    expect((engine as RecordingEngine).played).toContain('illegal-move');
  });

  it('does NOT play when soundEnabled is false', () => {
    const initial: GameState = {
      ...initialGameState(),
      settings: { ...initialGameState().settings, soundEnabled: false },
    };
    const { engine, setState } = renderHarness(initial);
    setState({ ...initial, dice: { d1: 3, d2: 5 } });
    expect((engine as RecordingEngine).played.length).toBe(0);
  });

  it('plays again once soundEnabled is re-enabled', () => {
    const initial: GameState = {
      ...initialGameState(),
      settings: { ...initialGameState().settings, soundEnabled: false },
    };
    const { engine, setState } = renderHarness(initial);
    setState({ ...initial, dice: { d1: 3, d2: 5 } });
    expect((engine as RecordingEngine).played.length).toBe(0);
    setState({
      ...initial,
      settings: { ...initial.settings, soundEnabled: true },
      dice: { d1: 3, d2: 5 },
    });
    // Setting toggled but dice didn't transition null → set (still set
    // from the previous update), so no new sound — that's correct.
    expect((engine as RecordingEngine).played.length).toBe(0);
    // Now clear dice then re-set to trigger another transition.
    setState({
      ...initial,
      settings: { ...initial.settings, soundEnabled: true },
      dice: null,
    });
    setState({
      ...initial,
      settings: { ...initial.settings, soundEnabled: true },
      dice: { d1: 4, d2: 4 },
    });
    expect((engine as RecordingEngine).played[0]?.startsWith('dice-roll-')).toBe(true);
  });

  it('a single illegal bump fires the clip exactly once', () => {
    const initial = withSound();
    const { engine, bumpIllegal, setState } = renderHarness(initial);
    bumpIllegal();
    // Unrelated state change should NOT re-fire the illegal clip.
    setState({ ...initial, selection: 24 });
    const illegalCount = (engine as RecordingEngine).played.filter(
      (id) => id === 'illegal-move'
    ).length;
    expect(illegalCount).toBe(1);
  });
});
