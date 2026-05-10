# `src/dice/` — RNG and dice

Single source of dice randomness. Production uses `crypto.getRandomValues`; tests inject a deterministic seedable PRNG.

## Invariants

- **Pure module.** No DOM, no React, no `localStorage`, no `window`. The one approved exception is `crypto`, a Web platform global available in all target browsers and jsdom.
- **One source of dice randomness.** No other module rolls dice. The reducer's `RollDice` action receives an injected `Rng` from the React provider; tests pass `seededRng(N)`.
- **Uniform output.** `cryptoRng.nextInt(max)` rejects samples in the modulo bias zone, so values are uniform on `[0, max)`. `seededRng` is mulberry32 — adequate equidistribution for six-sided dice; not cryptographically strong (never use in production).

## Public API summary

| File      | Exports                                                                                                    |
| --------- | ---------------------------------------------------------------------------------------------------------- |
| `rng.ts`  | `Rng` interface (`nextInt(max): number`). `cryptoRng` singleton. `seededRng(seed): Rng`.                   |
| `dice.ts` | `DieValue` (1..6 union). `Dice` interface (`{d1, d2}`). `rollDice(rng): Dice`. `isDoubles(dice): boolean`. |

## Files in this directory

- **`rng.ts`** — the RNG abstraction. `cryptoRng` wraps `crypto.getRandomValues` with rejection sampling for uniformity. `seededRng(seed)` constructs a mulberry32-backed deterministic Rng for tests.
- **`dice.ts`** — `rollDice(rng)` rolls two `DieValue` faces. `isDoubles` is a one-liner for the doubles check.

## Statistical fairness

`tests/integration/diceFairness.test.ts` rolls 100 000 dice through `seededRng(N)`, runs a χ² test, and asserts uniform face distribution (each of 1..6 within tolerance) and an even doubles rate (1/6 of all rolls). The sample size and tolerance are captured in ADR-0012.

## Where to look next

- For "how is the RNG injected for tests?" see [`docs/architecture.md`](../../docs/architecture.md#data-flow-for-a-single-human-turn) — the `GameProvider` accepts an `rng?: Rng` prop; tests pass `seededRng(...)` to it.
