import { describe, it, expect } from 'vitest';
import { isDoubles, rollDice } from '../../src/dice/dice';
import { seededRng } from '../../src/dice/rng';

describe('dice/dice: rollDice', () => {
  it('returns two values in 1..6', () => {
    const rng = seededRng(7);
    for (let i = 0; i < 100; i++) {
      const dice = rollDice(rng);
      expect(dice.d1).toBeGreaterThanOrEqual(1);
      expect(dice.d1).toBeLessThanOrEqual(6);
      expect(dice.d2).toBeGreaterThanOrEqual(1);
      expect(dice.d2).toBeLessThanOrEqual(6);
    }
  });

  it('is deterministic when seeded', () => {
    const a = rollDice(seededRng(1234));
    const b = rollDice(seededRng(1234));
    expect(a).toEqual(b);
  });

  it('produces a doubles roll some of the time over a sample', () => {
    const rng = seededRng(99);
    let doubles = 0;
    for (let i = 0; i < 600; i++) {
      if (isDoubles(rollDice(rng))) doubles++;
    }
    // Expect ~100; flag implausible deviations.
    expect(doubles).toBeGreaterThan(50);
    expect(doubles).toBeLessThan(180);
  });
});

describe('dice/dice: isDoubles', () => {
  it('is true iff d1 === d2', () => {
    expect(isDoubles({ d1: 3, d2: 3 })).toBe(true);
    expect(isDoubles({ d1: 3, d2: 4 })).toBe(false);
  });
});
