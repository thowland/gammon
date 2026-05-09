/**
 * Sprint 1 smoke module.
 *
 * Exists only so the integration test tier has a second pure module to
 * compose with `src/rules/smoke.ts`. Will be deleted (or replaced with
 * the real dice/rng module) in Sprint 2.
 */

/** Double a number. Trivial pure function used by the integration smoke test. */
export function double(n: number): number {
  return n * 2;
}
