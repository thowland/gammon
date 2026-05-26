/**
 * AudioEngine — Web Audio API wrapper.
 *
 * Responsibilities:
 *   - Create a single `AudioContext` lazily (the first user gesture
 *     plus the first preload, whichever comes first). The context can
 *     legally be created while still in `suspended` state — we just
 *     can't *play* through it until the browser's autoplay policy is
 *     satisfied by a user gesture.
 *   - Fetch + decode every clip in {@link ALL_SOUND_IDS} once via
 *     {@link preload}; cache the resulting `AudioBuffer`s.
 *   - Listen for the first user gesture (pointerdown / keydown /
 *     touchstart) and call `context.resume()` from that handler — the
 *     only place the resume call is guaranteed to count as a "user
 *     activation" across all browsers.
 *   - Log warnings on fetch/decode failures so missing or
 *     undecodable assets show up in the dev console.
 *   - Provide a no-op default so the React tree can render without
 *     audio (jsdom tests; environments without `AudioContext`).
 *
 * ADR-0022 documents the design decisions (why Web Audio over
 * `<audio>`, why WAV, why preload everything upfront).
 */

import { type SoundId, ALL_SOUND_IDS, SOUNDS, soundUrl } from './sounds';

/** Minimal AudioEngine surface used by the React layer. Mock-friendly. */
export interface AudioEngine {
  /**
   * Fetch + decode every catalogued sound. Idempotent — subsequent
   * calls return the same in-flight promise. Safe to call before any
   * user gesture; only `play()` needs an unlocked context.
   */
  preload(): Promise<void>;

  /** Play a sound by id. No-ops when audio isn't supported or muted. */
  play(id: SoundId): void;

  /** Mute / unmute. Muted = `play()` becomes a no-op. */
  setMuted(muted: boolean): void;
}

const isBrowserLike = (): boolean =>
  typeof window !== 'undefined' && typeof document !== 'undefined';

/**
 * Web Audio implementation. Production engine.
 */
export class WebAudioEngine implements AudioEngine {
  private context: AudioContext | null = null;
  private buffers = new Map<SoundId, AudioBuffer>();
  private loadPromise: Promise<void> | null = null;
  private muted = false;
  private unlockBound = false;

  private createContext(): AudioContext | null {
    if (this.context !== null) return this.context;
    const Ctor =
      (globalThis as { AudioContext?: typeof AudioContext }).AudioContext ??
      (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.context = new Ctor();
    } catch (e) {
      console.warn('[audio] AudioContext creation failed:', e);
      return null;
    }
    this.bindUnlockListeners();
    return this.context;
  }

  /**
   * Register one-shot user-gesture listeners that resume the context.
   * Browsers (especially iOS Safari) only allow `resume()` to actually
   * unlock playback when called from within a user-gesture handler.
   * The listeners are passive and remove themselves after running.
   */
  private bindUnlockListeners(): void {
    if (this.unlockBound) return;
    if (!isBrowserLike()) return;
    this.unlockBound = true;
    const unlock = (): void => {
      const ctx = this.context;
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch((e) => {
          console.warn('[audio] AudioContext.resume() rejected:', e);
        });
      }
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    window.addEventListener('touchstart', unlock, { passive: true });
  }

  preload(): Promise<void> {
    if (this.loadPromise) return this.loadPromise;
    const ctx = this.createContext();
    if (!ctx) return Promise.resolve();
    this.loadPromise = (async () => {
      await Promise.all(
        ALL_SOUND_IDS.map(async (id) => {
          const url = soundUrl(id);
          try {
            const res = await fetch(url);
            if (!res.ok) {
              console.warn(`[audio] ${id}: fetch ${url} → ${res.status}`);
              return;
            }
            const arr = await res.arrayBuffer();
            // Decode using the live AudioContext (not an offline one) —
            // most compatible across browsers, especially Safari.
            const buf = await ctx.decodeAudioData(arr);
            this.buffers.set(id, buf);
          } catch (e) {
            console.warn(`[audio] ${id}: load/decode failed for ${url}`, e);
          }
        })
      );
    })();
    return this.loadPromise;
  }

  play(id: SoundId): void {
    if (this.muted) return;
    const buf = this.buffers.get(id);
    if (!buf) {
      // Either preload hasn't completed yet, or this clip failed to
      // load. Log once per missing id so dev can spot it; subsequent
      // misses on the same id stay quiet.
      if (!this.warnedMissing.has(id)) {
        this.warnedMissing.add(id);
        console.warn(`[audio] no buffer for "${id}" — preload incomplete or asset missing`);
      }
      return;
    }
    const ctx = this.context;
    if (!ctx) return;
    // Best-effort resume in case the unlock listeners haven't fired
    // yet. resume() is async; we don't await it. The first sound after
    // a fresh page load may not play if the context is still suspended,
    // but every subsequent sound will.
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = SOUNDS[id].volume;
    src.connect(gain).connect(ctx.destination);
    try {
      src.start();
    } catch (e) {
      console.warn(`[audio] start() failed for ${id}:`, e);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  /** Track "missing buffer" warnings so we log each id at most once. */
  private warnedMissing = new Set<SoundId>();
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
