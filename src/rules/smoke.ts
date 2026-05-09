/**
 * Sprint 1 smoke module.
 *
 * Exists only so the unit and integration test tiers have a real pure
 * function to exercise while the rules engine is empty. Will be deleted
 * (or replaced with proper rules engine code) in Sprint 2.
 */

/** Sum two numbers. Trivial pure function used by the unit smoke test. */
export function add(a: number, b: number): number {
  return a + b;
}
