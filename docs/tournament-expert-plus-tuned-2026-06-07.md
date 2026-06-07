# Engine tournament report

Generated: 2026-06-07T14:15:19.692Z

## Configuration

- Engines: intermediate, expert, expert-plus
- Matches per pairing: 100
- Match target: 5 points
- Base seed: 1
- Total wall time: 9m 3s

## Elo ratings

Computed via Bradley-Terry MLE from pairwise match results.
Mean anchored at 1500. Higher is stronger.

| Rank | Engine       |  Elo |
| ---: | ------------ | ---: |
|    1 | expert-plus  | 1668 |
|    2 | expert       | 1429 |
|    3 | intermediate | 1403 |

## Win matrix (row vs column, row's match win rate with 95% CI)

| vs               | intermediate                   | expert                         | expert-plus                    |
| ---------------- | ------------------------------ | ------------------------------ | ------------------------------ |
| **intermediate** | —                              | 46.0% (36.6%–55.7%)<br/>46/100 | 18.0% (11.7%–26.7%)<br/>18/100 |
| **expert**       | 54.0% (44.3%–63.4%)<br/>54/100 | —                              | 20.0% (13.3%–28.9%)<br/>20/100 |
| **expert-plus**  | 82.0% (73.3%–88.3%)<br/>82/100 | 80.0% (71.1%–86.7%)<br/>80/100 | —                              |

## Per-pairing detail

| Pairing                     | A wins | B wins | Aborted | A pts | B pts | Avg games/match | Avg ½-turns/match |   Time |
| --------------------------- | -----: | -----: | ------: | ----: | ----: | --------------: | ----------------: | -----: |
| intermediate vs expert      |     46 |     54 |       0 |   368 |   395 |             6.3 |               311 |   2.8s |
| intermediate vs expert-plus |     18 |     82 |       0 |   233 |   477 |             5.7 |               281 | 4m 36s |
| expert vs expert-plus       |     20 |     80 |       0 |   220 |   476 |             5.7 |               271 | 4m 24s |

## Methodology

- **Match format**: each pairing plays `--matches` matches to `--target` points with the doubling cube enabled. Seats alternate each match to remove first-mover bias.
- **Cube logic**: each engine uses its own `shouldOfferDouble` / `shouldAcceptDouble` at the start of every turn. Crawford is honoured via the existing `rules/match.ts` helpers.
- **Dice**: each match seeds an independent mulberry32 PRNG (`seededRng`), derived from `--seed` plus the pairing/match index. A separate PRNG seeds strategy tie-break randomness so cycling seats does not perturb the dice stream.
- **AI cannot cheat**: strategies receive only the `AIStrategyContext` / `AICubeContext` they receive in the app. They never see the dice RNG, future rolls, or any internal state outside the rules engine's public API.
- **Runaway guard**: a game past 400 half-turns is treated as a draw and the match ends. In a healthy run `Aborted` is 0 or near-0.
- **Confidence intervals**: 95% Wilson score interval on the row engine's match-win proportion.
- **Elo**: ratings are fit by Bradley-Terry MLE from the pairwise win counts (200-500 iterations of gradient ascent). Mean anchored at 1500.
