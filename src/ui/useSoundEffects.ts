/**
 * `useSoundEffects` — wires {@link AudioEngine} to state transitions.
 *
 * Watches the reducer state, calls {@link computeSoundsToPlay} on each
 * change, and asks the engine to play the resulting clips. Respects
 * `state.settings.soundEnabled` — when disabled, the hook leaves the
 * engine muted and no sound plays.
 *
 * ADR-0022 documents the design. Tests inject a `NoopAudioEngine` (or
 * a recording mock) via the optional `engineOverride` argument so the
 * decision logic can be exercised under jsdom.
 */

import { useEffect, useMemo, useRef } from 'react';
import { type AudioEngine, WebAudioEngine } from '../audio/AudioEngine';
import { type SoundTriggerInput, computeSoundsToPlay } from '../audio/triggers';
import type { GameState } from '../state/game';

export interface UseSoundEffectsOptions {
  /** Override the engine — tests pass a recording mock. */
  readonly engineOverride?: AudioEngine;
}

/**
 * Subscribe to state transitions and play the resulting sounds.
 *
 * `state` is the current `GameState`; the hook stashes the previous
 * value in a ref so the trigger function gets the prev → next diff.
 *
 * `illegalAttemptTick` is a monotonic counter incremented by the
 * dispatch wrapper every time it detects an illegal `MoveChecker`
 * attempt. The hook fires `illegal-move` exactly when the counter
 * changes, regardless of whether the rest of `state` changed (an
 * illegal attempt leaves the reducer state untouched).
 */
export function useSoundEffects(
  state: GameState,
  illegalAttemptTick: number,
  options: UseSoundEffectsOptions = {}
): void {
  // Lazily create the production engine. Memoised so the same instance
  // survives re-renders; preload runs once on mount.
  const engine = useMemo<AudioEngine>(
    () => options.engineOverride ?? new WebAudioEngine(),
    [options.engineOverride]
  );

  // Preload on mount. The engine's `preload()` is idempotent and
  // tolerates missing files (each unfetchable id silently becomes a
  // no-op `play`).
  useEffect(() => {
    void engine.preload();
  }, [engine]);

  // Mirror `state.settings.soundEnabled` to engine mute state.
  useEffect(() => {
    engine.setMuted(!state.settings.soundEnabled);
  }, [engine, state.settings.soundEnabled]);

  // The prev/next diff that drives playback. We compare against the
  // ref-stored previous state and update the ref on every run.
  const prevRef = useRef<GameState>(state);
  // Tracks the last illegal-attempt counter we acted on, so a stable
  // counter doesn't re-fire the sound.
  const prevIllegalTickRef = useRef<number>(illegalAttemptTick);

  useEffect(() => {
    const prev = prevRef.current;
    const illegalJustHappened = illegalAttemptTick !== prevIllegalTickRef.current;
    prevIllegalTickRef.current = illegalAttemptTick;

    const input: SoundTriggerInput = {
      prev,
      next: state,
      illegalAttempt: illegalJustHappened,
    };
    const sounds = computeSoundsToPlay(input);
    for (const id of sounds) {
      engine.play(id);
    }
    prevRef.current = state;
  }, [state, illegalAttemptTick, engine]);
}
