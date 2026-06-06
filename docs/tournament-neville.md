# Engine tournament report

Generated: 2026-06-06T22:05:13.386Z

## Configuration

- Engines: neville, expert-plus, aggressive-jerk
- Matches per pairing: 100
- Match target: 5 points
- Base seed: 1
- Total wall time: 19m 26s

## Elo ratings

Computed via Bradley-Terry MLE from pairwise match results.
Mean anchored at 1500. Higher is stronger.

| Rank | Engine          |  Elo |
| ---: | --------------- | ---: |
|    1 | aggressive-jerk | 1726 |
|    2 | expert-plus     | 1574 |
|    3 | neville         | 1200 |

## Win matrix (row vs column, row's match win rate with 95% CI)

| vs                  | neville                        | expert-plus                    | aggressive-jerk                |
| ------------------- | ------------------------------ | ------------------------------ | ------------------------------ |
| **neville**         | —                              | 13.0% (7.8%–21.0%)<br/>13/100  | 2.0% (0.6%–7.0%)<br/>2/100     |
| **expert-plus**     | 87.0% (79.0%–92.2%)<br/>87/100 | —                              | 32.0% (23.7%–41.7%)<br/>32/100 |
| **aggressive-jerk** | 98.0% (93.0%–99.4%)<br/>98/100 | 68.0% (58.3%–76.3%)<br/>68/100 | —                              |

## Per-pairing detail

| Pairing                        | A wins | B wins | Aborted | A pts | B pts | Avg games/match | Avg ½-turns/match |   Time |
| ------------------------------ | -----: | -----: | ------: | ----: | ----: | --------------: | ----------------: | -----: |
| neville vs expert-plus         |     13 |     87 |       0 |   220 |   479 |             6.0 |               275 | 5m 28s |
| neville vs aggressive-jerk     |      2 |     98 |       0 |    81 |   526 |             4.5 |               220 | 4m 12s |
| expert-plus vs aggressive-jerk |     32 |     68 |       0 |   290 |   422 |             5.8 |               308 | 9m 46s |

## Methodology

- **Match format**: each pairing plays `--matches` matches to `--target` points with the doubling cube enabled. Seats alternate each match to remove first-mover bias.
- **Cube logic**: each engine uses its own `shouldOfferDouble` / `shouldAcceptDouble` at the start of every turn. Crawford is honoured via the existing `rules/match.ts` helpers.
- **Dice**: each match seeds an independent mulberry32 PRNG (`seededRng`), derived from `--seed` plus the pairing/match index. A separate PRNG seeds strategy tie-break randomness so cycling seats does not perturb the dice stream.
- **AI cannot cheat**: strategies receive only the `AIStrategyContext` / `AICubeContext` they receive in the app. They never see the dice RNG, future rolls, or any internal state outside the rules engine's public API.
- **Runaway guard**: a game past 400 half-turns is treated as a draw and the match ends. In a healthy run `Aborted` is 0 or near-0.
- **Confidence intervals**: 95% Wilson score interval on the row engine's match-win proportion.
- **Elo**: ratings are fit by Bradley-Terry MLE from the pairwise win counts (200-500 iterations of gradient ascent). Mean anchored at 1500.
