/**
 * Random-number generation for the dice subsystem.
 *
 * Architectural invariant (CLAUDE.md #5): production dice use
 * `crypto.getRandomValues`; tests inject a deterministic seedable
 * implementation. There is exactly one source of dice randomness.
 *
 * This module is pure: no DOM, no React, no localStorage, no `window`.
 * `crypto` is a Web platform global available in browsers, jsdom, and
 * modern Node — using it here does not violate the pure-modules rule
 * because pure modules may use platform crypto primitives but not
 * UI/state primitives.
 */

/**
 * Minimal RNG interface. Returns an integer uniformly distributed in
 * `[0, max)` (i.e., 0 inclusive, `max` exclusive).
 *
 * Implementations must reject `max <= 0` and non-integer `max`.
 */
export interface Rng {
  nextInt(max: number): number;
}

const ASSERT_POSITIVE_INT = (max: number): void => {
  if (!Number.isInteger(max) || max <= 0) {
    throw new RangeError(`Rng.nextInt: max must be a positive integer, got ${max}`);
  }
};

/**
 * Production RNG.
 *
 * Uses `crypto.getRandomValues` to fill a `Uint32Array(1)` and rejects
 * outputs in the upper "bias zone" so the modulo over `max` is uniform.
 * The bias zone is the largest multiple-of-max range less than 2^32; we
 * resample on the rare (worst case ~1 in 2^31 with max=6) reject.
 */
export const cryptoRng: Rng = {
  nextInt(max: number): number {
    ASSERT_POSITIVE_INT(max);
    const buf = new Uint32Array(1);
    // Largest multiple of `max` that fits in 2^32.
    const limit = Math.floor(0x1_0000_0000 / max) * max;
    // Resample until we land below the limit (eliminates modulo bias).
    // crypto is a Web platform global; available in all target browsers
    // and jsdom. We guard for environments without it just in case.
    const c = globalThis.crypto;
    if (!c?.getRandomValues) {
      throw new Error('cryptoRng: crypto.getRandomValues is not available in this environment');
    }
    // Bounded loop in practice: rejection probability is < 1 / 2^29.
    for (let i = 0; i < 16; i++) {
      c.getRandomValues(buf);
      const v = buf[0]!;
      if (v < limit) return v % max;
    }
    // Defensive fallback — extraordinarily unlikely to reach here.
    c.getRandomValues(buf);
    return buf[0]! % max;
  },
};

/**
 * Construct a deterministic, seedable RNG suitable for tests.
 *
 * Implementation: mulberry32 — a small, well-known 32-bit PRNG with
 * decent equidistribution for our use (rolling six-sided dice). NOT
 * cryptographically strong; never use in production.
 *
 * @param seed any 32-bit unsigned integer; reproducible per seed.
 */
export function seededRng(seed: number): Rng {
  // mulberry32 keeps state in a single u32.
  let state = seed >>> 0;
  return {
    nextInt(max: number): number {
      ASSERT_POSITIVE_INT(max);
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      const u32 = ((t ^ (t >>> 14)) >>> 0) % 0x1_0000_0000;
      return u32 % max;
    },
  };
}
