/**
 * Dice rolling for Gammon.
 *
 * Sprint 2 scope: roll two dice, each 1..6. Doubles handling (a doubled
 * roll plays four times) is the responsibility of whatever consumes the
 * `Dice` shape — Sprint 3 will model "remaining dice values" in the
 * state reducer using this primitive.
 *
 * Pure module — no DOM, no React, no localStorage.
 */

import type { Rng } from './rng';

/** A single die face: 1..6. */
export type DieValue = 1 | 2 | 3 | 4 | 5 | 6;

/** A two-die roll. The two values are not necessarily distinct (doubles). */
export interface Dice {
  readonly d1: DieValue;
  readonly d2: DieValue;
}

/** True iff both dice show the same face. */
export function isDoubles(dice: Dice): boolean {
  return dice.d1 === dice.d2;
}

/**
 * Roll two dice using the supplied RNG.
 *
 * The state reducer wires in `cryptoRng` for production and a
 * `seededRng(...)` for tests so dice are deterministic in tests but
 * cryptographically strong at runtime.
 */
export function rollDice(rng: Rng): Dice {
  return {
    d1: rollOne(rng),
    d2: rollOne(rng),
  };
}

function rollOne(rng: Rng): DieValue {
  // RNG returns 0..5; shift to 1..6.
  const v = rng.nextInt(6) + 1;
  return v as DieValue;
}
