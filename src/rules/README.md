# `src/rules/` — pure rules engine

The source of truth for backgammon legality. Every move dispatched by the reducer is gated by a function in this folder. The AI consumes the same public API the human does.

## Invariants

- **Pure module.** No DOM, no React, no `localStorage`, no `window`. ESLint blocks `react`, `react-dom`, and `../ui/*` imports here (`eslint.config.js`).
- **No I/O, no globals other than platform crypto types.** `dice/rng.ts` is the one approved Web-platform-globals user.
- **Deterministic.** Every public function is `(input) -> output`. The AI's "cannot cheat" guarantee depends on that.

## Public API summary

| File          | Exports                                                                                                                                                                                                                                                          |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `board.ts`    | `Side`, `PointIndex`, `Position`, `PointState`, `SideBucket`, `Board`. `CHECKERS_PER_SIDE`, `POINT_MIN`, `POINT_MAX`. `isPointIndex`, `isPosition`. `emptyBoard`, `initialBoard`. `getPoint`, `checkerCount`. `placeChecker`, `removeChecker`, `moveOneChecker`. |
| `moves.ts`    | `SingleMove`, `DIRECTION`. `legalMoves`, `legalDestinationsFrom`, `isLegalMove`, `dieForMove`.                                                                                                                                                                   |
| `turnPlay.ts` | `TurnPlay`, `ApplyResult`. `legalTurnPlays`, `applySingleMove`, `isDanced`, `distinctLegalEndPositions`.                                                                                                                                                         |
| `bearOff.ts`  | `canBearOff`, `bearOffMoves`, `bearOffDestinationsFrom`.                                                                                                                                                                                                         |
| `win.ts`      | `GameResult`, `GameResultType`. `checkGameOver`.                                                                                                                                                                                                                 |
| `match.ts`    | `MatchScore`, `MatchState`, `CubeValue`, `CubeOwner`, `CubeOffer`. `newMatch`, `applyGameResult`, `isMatchOver`, `matchWinner`, `nextMatchForNewGame`. Cube: `canOfferDouble`, `offerDouble`, `acceptDouble`, `dropDouble`, `nextCubeValue`.                     |
| `pipCount.ts` | `PipCounts`, `pipCountFor`, `pipCounts`, `distanceToOff`.                                                                                                                                                                                                        |
| `notation.ts` | `notateTurn`.                                                                                                                                                                                                                                                    |

## Files in this directory

- **`board.ts`** — board data model and low-level place/remove/move primitives. The `Board` shape (`points: PointState[]`, `bar: SideBucket`, `off: SideBucket`) is the canonical representation used everywhere else.
- **`moves.ts`** — per-die legal-move generation. Direction enforced per side. Bar entry has priority. Bear-off is appended via `bearOff.ts`.
- **`turnPlay.ts`** — full-turn search. `legalTurnPlays` enumerates every legal sequence of dice usage with must-use-max-dice and forced-higher-die filters. `applySingleMove` is the function the reducer calls to apply one move with hit semantics.
- **`bearOff.ts`** — `canBearOff` legality (all 15 in the home board) and `bearOffMoves` with the standard overshoot rule.
- **`win.ts`** — `checkGameOver` returns null while a game is in progress, or a `GameResult` (winner / loser / type / points) classifying normal vs. gammon vs. backgammon.
- **`match.ts`** — match-level state (target, running score, doubling cube, Crawford tracking) and the `applyGameResult` fold. The cube shipped in Phase 2 (ADR-0020): `cubeValue` is the widened `1 | 2 | ... | 64`, with `cubeOwner`, `pendingOffer`, `isCrawfordGame`, and `postCrawford`, plus the offer/accept/drop helpers. `applyGameResult` multiplies the stake by `cubeValue`.
- **`pipCount.ts`** — pip-distance summary used by the UI's `<PipCount>` component.
- **`notation.ts`** — `notateTurn` renders one turn as a single line in standard backgammon notation.

## Where to look next

- For the contract on each function, read the TSDoc on the export — the comments are authoritative.
- For the Sprint-by-sprint history (what landed when, why a particular shape was chosen), see `docs/decisions/0004-rules-engine-conventions.md`, ADR-0005, ADR-0006.
- For "how do I extend the rules engine?", see `docs/extending.md`.
