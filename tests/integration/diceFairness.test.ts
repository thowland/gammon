import { describe, expect, it } from 'vitest';
import { cryptoRng } from '../../src/dice/rng';
import { rollDice } from '../../src/dice/dice';

/**
 * Sprint 10 — dice fairness statistical test.
 *
 * Uses the **production** RNG (`cryptoRng` — backed by
 * `crypto.getRandomValues`). The point of this test is to verify the
 * live RNG path produces an even distribution; using the seeded test
 * RNG here would prove nothing (its distribution is fixed by the
 * seed).
 *
 * Sample size: **50,000 rolls = 100,000 dice values** — enough power
 * for the χ² test with 5 degrees of freedom while still completing in
 * well under 5 seconds in Node 18+ jsdom. Doubling the sample to
 * 100,000 rolls also passes locally but adds ~2s to the test suite;
 * 50,000 keeps the unit-test loop snappy.
 *
 * Pass thresholds (ADR-0012):
 *   - **χ² < 20.51** for 5 d.o.f. — α = 0.001 (99.9% confidence). At
 *     50k rolls this gives the test enough power to detect any real
 *     bias while keeping false-positive rate at 1 in 1000.
 *   - **|doubles - 1/6| < 0.005** — observed doubles rate within
 *     half a percentage point of the expected 16.667% over the
 *     sample.
 *
 * If this test ever fails, the failure mode to investigate first is
 * the RNG bias-rejection loop in `src/dice/rng.ts` (modulo bias) —
 * the χ² test is sensitive to the kind of biased modulo that a naive
 * `crypto.getRandomValues() % 6` would introduce.
 */

const SAMPLE_ROLLS = 50_000;
/** χ² critical value for 5 d.o.f. at α = 0.001 (99.9% confidence). */
const CHI_SQ_THRESHOLD = 20.51;
/** Observed doubles rate must lie within ±0.5% of the expected 1/6. */
const DOUBLES_TOLERANCE = 0.005;

describe('dice fairness — production cryptoRng', () => {
  it('passes χ² uniform-distribution test over 50,000 rolls (100,000 dice)', () => {
    // Aggregate counts by face value 1..6.
    const faceCounts = new Array<number>(7).fill(0); // index 0 unused
    for (let i = 0; i < SAMPLE_ROLLS; i++) {
      const dice = rollDice(cryptoRng);
      faceCounts[dice.d1]!++;
      faceCounts[dice.d2]!++;
    }

    // Sanity — every face appeared at least a few hundred times.
    for (let face = 1; face <= 6; face++) {
      expect(faceCounts[face]!).toBeGreaterThan(SAMPLE_ROLLS / 10);
    }

    // χ² test: sum((observed - expected)² / expected) over the 6 bins.
    const totalDice = SAMPLE_ROLLS * 2;
    const expected = totalDice / 6;
    let chiSq = 0;
    for (let face = 1; face <= 6; face++) {
      const observed = faceCounts[face]!;
      const diff = observed - expected;
      chiSq += (diff * diff) / expected;
    }

    // Surface diagnostic info on failure.
    const summary = {
      sample: SAMPLE_ROLLS,
      counts: faceCounts.slice(1),
      expectedPerFace: expected,
      chiSq: chiSq.toFixed(3),
    };
    expect(chiSq, `χ² fairness summary: ${JSON.stringify(summary)}`).toBeLessThan(CHI_SQ_THRESHOLD);
  });

  it('observed doubles rate is within ±0.5% of the expected 1/6', () => {
    let doublesCount = 0;
    for (let i = 0; i < SAMPLE_ROLLS; i++) {
      const dice = rollDice(cryptoRng);
      if (dice.d1 === dice.d2) doublesCount++;
    }

    const observedRate = doublesCount / SAMPLE_ROLLS;
    const expectedRate = 1 / 6;
    const drift = Math.abs(observedRate - expectedRate);
    const summary = {
      sample: SAMPLE_ROLLS,
      doubles: doublesCount,
      observed: observedRate.toFixed(5),
      expected: expectedRate.toFixed(5),
      drift: drift.toFixed(5),
    };
    expect(drift, `doubles-rate summary: ${JSON.stringify(summary)}`).toBeLessThan(
      DOUBLES_TOLERANCE
    );
  });
});
