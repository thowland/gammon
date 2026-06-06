# Engine tournament report

Generated: 2026-06-06T14:46:41.965Z

## Configuration

- Engines: beginner, intermediate, expert, expert-plus
- Matches per pairing: 100
- Match target: 5 points
- Base seed: 1
- Total wall time: 14m 48s

## Elo ratings

Computed via Bradley-Terry MLE from pairwise match results.
Mean anchored at 1500. Higher is stronger.

| Rank | Engine       |  Elo |
| ---: | ------------ | ---: |
|    1 | expert-plus  | 1745 |
|    2 | intermediate | 1548 |
|    3 | expert       | 1497 |
|    4 | beginner     | 1210 |

## Win matrix (row vs column, row's match win rate with 95% CI)

| vs               | beginner                       | intermediate                   | expert                         | expert-plus                    |
| ---------------- | ------------------------------ | ------------------------------ | ------------------------------ | ------------------------------ |
| **beginner**     | —                              | 4.0% (1.6%–9.8%)<br/>4/100     | 25.0% (17.5%–34.3%)<br/>25/100 | 4.0% (1.6%–9.8%)<br/>4/100     |
| **intermediate** | 96.0% (90.2%–98.4%)<br/>96/100 | —                              | 51.0% (41.3%–60.6%)<br/>51/100 | 22.0% (15.0%–31.1%)<br/>22/100 |
| **expert**       | 75.0% (65.7%–82.5%)<br/>75/100 | 49.0% (39.4%–58.7%)<br/>49/100 | —                              | 22.0% (15.0%–31.1%)<br/>22/100 |
| **expert-plus**  | 96.0% (90.2%–98.4%)<br/>96/100 | 78.0% (68.9%–85.0%)<br/>78/100 | 78.0% (68.9%–85.0%)<br/>78/100 | —                              |

## Per-pairing detail

| Pairing                     | A wins | B wins | Aborted | A pts | B pts | Avg games/match | Avg ½-turns/match |   Time |
| --------------------------- | -----: | -----: | ------: | ----: | ----: | --------------: | ----------------: | -----: |
| beginner vs intermediate    |      4 |     96 |       0 |   105 |   538 |             3.9 |               262 |   3.1s |
| beginner vs expert          |     25 |     75 |       0 |   249 |   472 |             4.8 |               261 |   2.9s |
| beginner vs expert-plus     |      4 |     96 |       0 |   119 |   549 |             4.1 |               234 | 5m 23s |
| intermediate vs expert      |     51 |     49 |       0 |   378 |   351 |             5.7 |               281 |   2.7s |
| intermediate vs expert-plus |     22 |     78 |       0 |   254 |   476 |             5.9 |               292 | 4m 53s |
| expert vs expert-plus       |     22 |     78 |       0 |   241 |   453 |             5.8 |               278 | 4m 24s |

## Methodology

- **Match format**: each pairing plays `--matches` matches to `--target` points with the doubling cube enabled. Seats alternate each match to remove first-mover bias.
- **Cube logic**: each engine uses its own `shouldOfferDouble` / `shouldAcceptDouble` at the start of every turn. Crawford is honoured via the existing `rules/match.ts` helpers.
- **Dice**: each match seeds an independent mulberry32 PRNG (`seededRng`), derived from `--seed` plus the pairing/match index. A separate PRNG seeds strategy tie-break randomness so cycling seats does not perturb the dice stream.
- **AI cannot cheat**: strategies receive only the `AIStrategyContext` / `AICubeContext` they receive in the app. They never see the dice RNG, future rolls, or any internal state outside the rules engine's public API.
- **Runaway guard**: a game past 400 half-turns is treated as a draw and the match ends. In a healthy run `Aborted` is 0 or near-0.
- **Confidence intervals**: 95% Wilson score interval on the row engine's match-win proportion.
- **Elo**: ratings are fit by Bradley-Terry MLE from the pairwise win counts (200-500 iterations of gradient ascent). Mean anchored at 1500.
