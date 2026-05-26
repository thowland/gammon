/**
 * AudioEngine — Web Audio API wrapper.
 *
 * Responsibilities:
 *   - Lazily create a single `AudioContext` (browser autoplay policy
 *     requires a user gesture before the context is unlocked; we
 *     create it the first time `play()` runs).
 *   - Fetch + decode every clip in {@link ALL_SOUND_IDS} once via
 *     {@link preload}; cache the resulting `AudioBuffer`s.
 *   - Provide a tiny {@link play} API that takes a `SoundId` and
 *     respects per-sound volume from the catalogue.
 *   - Provide a no-op default so the React tree can render without
 *     audio (jsdom tests; environments without `AudioContext`).
 *
 * Architectural notes:
 *   - This module DOES touch `window` / `globalThis` (Web Audio is a
 *     browser API), so it sits outside the pure layers and is only
 *     imported by the UI layer.
 *   - The {@link AudioEngine} interface is the seam for tests: a fake
 *     can record `play()` calls without touching the real audio
 *     pipeline. See `src/audio/MockAudioEngine.ts`.
 *
 * ADR-0022 documents the design decisions (why Web Audio over
 * `<audio>`, why WAV, why preload everything upfront, etc).
 */

import { type SoundId, ALL_SOUND_IDS, SOUNDS, soundUrl } from './sounds';

/**
 * Minimal AudioEngine surface used by the React layer. Mock-friendly:
 * tests pass a class that records calls without actually playing.
 */
export interface AudioEngine {
  /**
   * Fetch + decode every catalogued sound. Idempotent — subsequent
   * calls are no-ops. Safe to call before any user gesture; only
   * `play()` needs an unlocked context.
   */
  preload(): Promise<void>;

  /** Play a sound by id. No-ops when audio isn't supported or muted. */
  play(id: SoundId): void;

  /** Mute / unmute. Muted = `play()` becomes a no-op. */
  setMuted(muted: boolean): void;
}

/**
 * Web Audio implementation. Production engine.
 */
export class WebAudioEngine implements AudioEngine {
  private context: AudioContext | null = null;
  private buffers = new Map<SoundId, AudioBuffer>();
  private loadPromise: Promise<void> | null = null;
  private muted = false;

  /**
   * Get-or-create the AudioContext. We defer creation so the first
   * call happens during a user gesture (Roll click, etc.) on browsers
   * that require it. If `AudioContext` is missing (jsdom), returns
   * null and the engine becomes a no-op.
   */
  private ensureContext(): AudioContext | null {
    if (this.context !== null) {
      // Resume if a previous user gesture suspended it (some browsers).
      if (this.context.state === 'suspended') {
        void this.context.resume();
      }
      return this.context;
    }
    const Ctor =
      (globalThis as { AudioContext?: typeof AudioContext }).AudioContext ??
      (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.context = new Ctor();
      return this.context;
    } catch {
      return null;
    }
  }

  preload(): Promise<void> {
    if (this.loadPromise) return this.loadPromise;
    this.loadPromise = (async () => {
      // Use a temporary OfflineAudioContext for decoding so we don't
      // need a user gesture to fetch + decode. The decoded buffer is
      // portable across contexts (it's plain PCM).
      const OAC =
        (globalThis as { OfflineAudioContext?: typeof OfflineAudioContext }).OfflineAudioContext ??
        (globalThis as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
          .webkitOfflineAudioContext;
      if (!OAC) return;
      const decoder = new OAC(1, 1, 44100);
      await Promise.all(
        ALL_SOUND_IDS.map(async (id) => {
          try {
            const res = await fetch(soundUrl(id));
            if (!res.ok) return;
            const arr = await res.arrayBuffer();
            const buf = await decoder.decodeAudioData(arr);
            this.buffers.set(id, buf);
          } catch {
            // Asset missing or undecodable — silently skip; play() of
            // this id becomes a no-op.
          }
        })
      );
    })();
    return this.loadPromise;
  }

  play(id: SoundId): void {
    if (this.muted) return;
    const buf = this.buffers.get(id);
    if (!buf) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = SOUNDS[id].volume;
    src.connect(gain).connect(ctx.destination);
    try {
      src.start();
    } catch {
      // start() throws if the source is already started/stopped — only
      // happens on programming errors here, but guard so an audio bug
      // can't crash the game.
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }
}

/** No-op engine for tests / SSR / environments without Web Audio. */
export class NoopAudioEngine implements AudioEngine {
  async preload(): Promise<void> {
    /* no-op */
  }
  play(_id: SoundId): void {
    /* no-op */
  }
  setMuted(_muted: boolean): void {
    /* no-op */
  }
}
