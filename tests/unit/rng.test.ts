import { describe, it, expect, vi } from 'vitest';
import { cryptoRng, seededRng } from '../../src/dice/rng';

describe('dice/rng: seededRng', () => {
  it('is reproducible for a given seed', () => {
    const a = seededRng(0xc0ffee);
    const b = seededRng(0xc0ffee);
    const out = (rng = a): number[] => Array.from({ length: 50 }, () => rng.nextInt(6));
    expect(out(a)).toEqual(out(b));
  });

  it('different seeds produce different sequences', () => {
    const a = seededRng(1);
    const b = seededRng(2);
    const seqA = Array.from({ length: 20 }, () => a.nextInt(6));
    const seqB = Array.from({ length: 20 }, () => b.nextInt(6));
    expect(seqA).not.toEqual(seqB);
  });

  it('returns values in [0, max) for various max', () => {
    const r = seededRng(42);
    for (let i = 0; i < 100; i++) {
      const v = r.nextInt(6);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(6);
    }
    for (let i = 0; i < 50; i++) {
      const v = r.nextInt(2);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(2);
    }
  });

  it('rejects non-positive or non-integer max', () => {
    const r = seededRng(1);
    expect(() => r.nextInt(0)).toThrow();
    expect(() => r.nextInt(-1)).toThrow();
    expect(() => r.nextInt(1.5)).toThrow();
  });
});

describe('dice/rng: cryptoRng', () => {
  it('returns integers in [0, max)', () => {
    for (let i = 0; i < 200; i++) {
      const v = cryptoRng.nextInt(6);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(6);
    }
  });

  it('rejects non-positive max', () => {
    expect(() => cryptoRng.nextInt(0)).toThrow();
    expect(() => cryptoRng.nextInt(-1)).toThrow();
    expect(() => cryptoRng.nextInt(2.5)).toThrow();
  });

  it('produces a roughly uniform distribution over 6 (smoke check, not the χ²)', () => {
    const counts = new Array<number>(6).fill(0);
    const N = 6000;
    for (let i = 0; i < N; i++) {
      counts[cryptoRng.nextInt(6)]!++;
    }
    // Each face should be in roughly 1000 ± 200; loose because we don't
    // want a flake. The Sprint-10 χ² test will be the real fairness gate.
    for (const c of counts) {
      expect(c).toBeGreaterThan(700);
      expect(c).toBeLessThan(1300);
    }
  });

  it('throws if crypto.getRandomValues is missing', () => {
    // `globalThis.crypto` is an accessor with no setter under Node 20+,
    // so plain assignment throws in strict mode. `vi.stubGlobal` goes
    // through `Object.defineProperty`, which the (configurable) accessor
    // does allow, and `unstubAllGlobals` restores the descriptor.
    try {
      vi.stubGlobal('crypto', undefined);
      expect(() => cryptoRng.nextInt(6)).toThrow(/crypto.getRandomValues/);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
