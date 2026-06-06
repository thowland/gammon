#!/usr/bin/env tsx
/**
 * Engine-vs-engine tournament CLI.
 *
 * Usage:
 *   npm run tournament -- [flags]
 *   npx tsx scripts/tournament.ts [flags]
 *
 * Flags:
 *   --matches N      Matches per pairing (default 100)
 *   --target T       Match target points (default 5)
 *   --engines a,b,c  Comma-separated engine ids (default: all four)
 *                    Valid ids: beginner, intermediate, expert, expert-plus
 *   --seed S         Base RNG seed (default 1)
 *   --out PATH       Output Markdown path (default docs/tournament-results-YYYY-MM-DD.md)
 *   --smoke          Quick run: 3 matches per pairing, target 3, brief report
 *   --help           Print this message
 *
 * The CLI lives outside `src/` so it is allowed to do IO. The match
 * driver in `src/ai/tournament.ts` stays pure; this script just feeds
 * it seeds and writes a report.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { seededRng } from '../src/dice/rng.ts';
import {
  type AIStrategy,
  type MatchOutcome,
  ALL_STRATEGY_IDS,
  allRegisteredIds,
  getStrategy,
  getStrategyOrThrow,
  playMatch,
  registerStrategy,
} from '../src/ai/index.ts';

interface CliArgs {
  matches: number;
  target: number;
  /** Engine ids (any registered id, including tournament-only engines loaded via --load). */
  engines: string[];
  /** Files to dynamic-import before resolving --engines. */
  loadPaths: string[];
  seed: number;
  outPath: string;
  smoke: boolean;
}

/**
 * Parse argv. Does NOT validate `--engines` against the registry — that
 * happens after `--load` paths are dynamic-imported. The raw engine
 * list is captured here verbatim and resolved by `main`.
 */
function parseArgs(argv: string[]): { args: CliArgs; rawEngines: string | null } {
  const args: CliArgs = {
    matches: 100,
    target: 5,
    engines: [],
    loadPaths: [],
    seed: 1,
    outPath: defaultOutPath(),
    smoke: false,
  };
  let rawEngines: string | null = null;

  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const next = (): string => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`Missing value for ${flag}`);
      return v;
    };
    switch (flag) {
      case '--matches':
        args.matches = mustInt(next(), '--matches', 1);
        break;
      case '--target':
        args.target = mustInt(next(), '--target', 1);
        break;
      case '--engines':
        rawEngines = next();
        break;
      case '--load':
        args.loadPaths.push(next());
        break;
      case '--seed':
        args.seed = mustInt(next(), '--seed', 0);
        break;
      case '--out':
        args.outPath = resolve(process.cwd(), next());
        break;
      case '--smoke':
        args.smoke = true;
        break;
      case '--help':
      case '-h':
        printHelp();
        process.exit(0);
        break;
      default:
        if (flag === undefined) break;
        // tsx forwards `--` separately; ignore stray empty tokens.
        if (flag === '') break;
        throw new Error(`Unknown flag: ${flag}`);
    }
  }

  if (args.smoke) {
    args.matches = 3;
    args.target = 3;
  }

  return { args, rawEngines };
}

function mustInt(raw: string, name: string, min: number): number {
  const n = Number.parseInt(raw, 10);
  if (!Number.isInteger(n) || n < min) {
    throw new Error(`${name} must be an integer >= ${min}, got '${raw}'`);
  }
  return n;
}

/**
 * Resolve a comma-separated engine list against the registry. Call
 * after any `--load` paths have been dynamic-imported, so that
 * tournament-only engines are visible.
 */
function resolveEngineList(raw: string): string[] {
  const ids = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  for (const id of ids) {
    if (getStrategy(id) === undefined) {
      throw new Error(
        `Unknown engine id '${id}'. Registered: ${allRegisteredIds().join(', ')}. ` +
          `Use --load <path> to register an external engine first.`
      );
    }
  }
  // Dedup, preserve order.
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  if (out.length < 2) {
    throw new Error('Need at least 2 engines for a tournament.');
  }
  return out;
}

/**
 * Dynamic-import a user-supplied strategy file and ensure the
 * resulting `AIStrategy` is in the registry. Three accepted shapes:
 *
 *   1. Default-exported `AIStrategy` — auto-registered here.
 *   2. Named export `strategy: AIStrategy` — auto-registered here.
 *   3. Side-effecting module that calls `registerStrategy` at load —
 *      we just trust it; the next `--engines` lookup will validate.
 */
async function loadStrategyFile(filePath: string): Promise<void> {
  const abs = resolve(process.cwd(), filePath);
  // Dynamic imports need a file:// URL on Node to work cross-platform.
  const mod: unknown = await import(pathToFileURL(abs).href);
  const candidate =
    (mod as { default?: unknown }).default ?? (mod as { strategy?: unknown }).strategy ?? null;
  if (candidate !== null && isAIStrategy(candidate)) {
    if (getStrategy(candidate.id) === undefined) {
      registerStrategy(candidate);
    }
    // If already registered, assume the module also registered itself
    // — silent no-op rather than throwing.
    return;
  }
  // Module had no recognisable export. If it registered something via
  // side effect, allRegisteredIds() will reveal it — we don't need to
  // do anything here. If it didn't, the engine-list check will fail
  // with a useful message.
}

function isAIStrategy(x: unknown): x is AIStrategy {
  if (typeof x !== 'object' || x === null) return false;
  const obj = x as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.displayName === 'string' &&
    typeof obj.chooseTurnPlay === 'function' &&
    typeof obj.shouldOfferDouble === 'function' &&
    typeof obj.shouldAcceptDouble === 'function'
  );
}

function defaultOutPath(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return resolve(process.cwd(), `docs/tournament-results-${y}-${m}-${day}.md`);
}

function printHelp(): void {
  const help = `
Engine-vs-engine tournament CLI.

Usage:
  npm run tournament -- [flags]

Flags:
  --matches N      Matches per pairing (default 100)
  --target T       Match target points (default 5)
  --engines a,b,c  Comma-separated engine ids (default: all built-ins).
                   Built-in ids: ${ALL_STRATEGY_IDS.join(', ')}
                   Tournament-only ids become available after --load.
  --load PATH      Dynamic-import a strategy file before resolving --engines.
                   May be specified multiple times. The module must
                   default-export an AIStrategy, export it as 'strategy',
                   or call registerStrategy() on load. See
                   docs/extending-ai-engines.md.
  --seed S         Base RNG seed (default 1)
  --out PATH       Output Markdown path (default docs/tournament-results-YYYY-MM-DD.md)
  --smoke          Quick sanity run: 3 matches per pairing, target 3
  --help           Print this message

Examples:
  # Default round-robin of built-ins:
  npm run tournament

  # Tournament-test the example random baseline:
  npm run tournament -- --load examples/strategies/random.ts \\
    --engines random,beginner,expert-plus --matches 50
`;
  process.stdout.write(help.trimStart());
}

// --- Pairing iteration & per-pairing match driver ------------------------

interface PairingResult {
  readonly a: string;
  readonly b: string;
  readonly matches: number;
  /** Matches won by `a`. */
  readonly aWins: number;
  /** Matches won by `b`. */
  readonly bWins: number;
  /** Matches with no winner (runaway guard). */
  readonly aborted: number;
  /** Total points scored by `a` across all matches. */
  readonly aPoints: number;
  /** Total points scored by `b` across all matches. */
  readonly bPoints: number;
  /** Total half-turns across all matches. */
  readonly totalHalfTurns: number;
  /** Total games played across all matches. */
  readonly totalGames: number;
  /** Elapsed wall-clock ms for this pairing. */
  readonly elapsedMs: number;
}

function runPairing(
  a: string,
  b: string,
  matches: number,
  target: number,
  seed: number,
  pairingIdx: number,
  pairingsTotal: number,
  onProgress: (current: number) => void
): PairingResult {
  const stratA: AIStrategy = getStrategyOrThrow(a);
  const stratB: AIStrategy = getStrategyOrThrow(b);
  const start = Date.now();
  let aWins = 0;
  let bWins = 0;
  let aborted = 0;
  let aPoints = 0;
  let bPoints = 0;
  let totalHalfTurns = 0;
  let totalGames = 0;

  for (let m = 0; m < matches; m++) {
    // Alternate seats: even matches → a is white, odd → a is black.
    const aIsWhite = m % 2 === 0;
    const whiteStrat = aIsWhite ? stratA : stratB;
    const blackStrat = aIsWhite ? stratB : stratA;

    // Derive deterministic per-match seeds. The dice & strategy
    // streams are independent so cycling seats does not perturb dice.
    const diceSeed = seed * 1_000_003 + pairingIdx * 7919 + m * 31;
    const strategySeed = seed * 2_000_003 + pairingIdx * 7927 + m * 37;
    const out: MatchOutcome = playMatch(
      whiteStrat,
      blackStrat,
      target,
      seededRng(diceSeed >>> 0),
      seededRng(strategySeed >>> 0)
    );

    totalGames += out.gamesPlayed;
    totalHalfTurns += out.totalHalfTurns;
    if (out.winner === null) {
      aborted++;
    } else {
      const aWonThisMatch =
        (out.winner === 'white' && aIsWhite) || (out.winner === 'black' && !aIsWhite);
      if (aWonThisMatch) aWins++;
      else bWins++;
    }
    // Points: track per-side aggregate from the final match score.
    if (aIsWhite) {
      aPoints += out.finalScore.white;
      bPoints += out.finalScore.black;
    } else {
      aPoints += out.finalScore.black;
      bPoints += out.finalScore.white;
    }

    onProgress(m + 1);
  }

  return {
    a,
    b,
    matches,
    aWins,
    bWins,
    aborted,
    aPoints,
    bPoints,
    totalHalfTurns,
    totalGames,
    elapsedMs: Date.now() - start,
    // pairingIdx and pairingsTotal are used by the progress reporter
    // (passed via closure), not stored.
  };
}

// --- Stats: Wilson CI & Elo ----------------------------------------------

/** 95% Wilson score interval for a binomial proportion. */
function wilson95(successes: number, n: number): { readonly lo: number; readonly hi: number } {
  if (n === 0) return { lo: 0, hi: 0 };
  const z = 1.96;
  const p = successes / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { lo: Math.max(0, center - margin), hi: Math.min(1, center + margin) };
}

/**
 * Fit Elo ratings from pairwise match results via iterated logistic
 * regression (Bradley-Terry MLE). All ratings start at 1500. Each
 * iteration updates each rating by a small gradient step toward the
 * residual between observed and expected wins.
 *
 * For 4 engines and ~600 matches this converges to ~0.5 Elo within ~200
 * iterations. We anchor the mean rating at 1500 so the absolute scale
 * is stable across runs.
 */
function fitElo(engines: string[], pairings: PairingResult[]): Map<string, number> {
  const ratings = new Map<string, number>();
  for (const id of engines) ratings.set(id, 1500);
  const K = 4; // step size in Elo units per "win unit" of residual

  // Build a flat list of pairwise (a, b, aWins, decided) records.
  // Symmetrize: each pairing contributes one record. Aborted matches
  // are excluded from the denominator.
  const records: ReadonlyArray<{
    a: string;
    b: string;
    aWins: number;
    decided: number;
  }> = pairings.map((p) => ({
    a: p.a,
    b: p.b,
    aWins: p.aWins,
    decided: p.aWins + p.bWins,
  }));

  for (let iter = 0; iter < 500; iter++) {
    const grad = new Map<string, number>();
    for (const id of engines) grad.set(id, 0);
    for (const rec of records) {
      if (rec.decided === 0) continue;
      const rA = ratings.get(rec.a)!;
      const rB = ratings.get(rec.b)!;
      const expectedA = 1 / (1 + Math.pow(10, (rB - rA) / 400));
      const residual = rec.aWins - expectedA * rec.decided;
      grad.set(rec.a, grad.get(rec.a)! + residual);
      grad.set(rec.b, grad.get(rec.b)! - residual);
    }
    let maxStep = 0;
    for (const id of engines) {
      const step = K * grad.get(id)!;
      ratings.set(id, ratings.get(id)! + step);
      maxStep = Math.max(maxStep, Math.abs(step));
    }
    // Re-anchor the mean to 1500.
    let sum = 0;
    for (const id of engines) sum += ratings.get(id)!;
    const offset = 1500 - sum / engines.length;
    for (const id of engines) ratings.set(id, ratings.get(id)! + offset);
    if (maxStep < 0.05) break;
  }

  return ratings;
}

// --- Reporting -----------------------------------------------------------

function formatPct(p: number): string {
  return (p * 100).toFixed(1) + '%';
}

function buildReport(
  args: CliArgs,
  pairings: PairingResult[],
  elo: Map<string, number>,
  totalElapsedMs: number
): string {
  const lines: string[] = [];
  const isoDate = new Date().toISOString();
  lines.push('# Engine tournament report');
  lines.push('');
  lines.push(`Generated: ${isoDate}`);
  lines.push('');
  lines.push('## Configuration');
  lines.push('');
  lines.push(`- Engines: ${args.engines.join(', ')}`);
  lines.push(`- Matches per pairing: ${args.matches}`);
  lines.push(`- Match target: ${args.target} points`);
  lines.push(`- Base seed: ${args.seed}`);
  lines.push(`- Total wall time: ${formatDuration(totalElapsedMs)}`);
  lines.push('');

  // Elo table sorted descending.
  lines.push('## Elo ratings');
  lines.push('');
  lines.push('Computed via Bradley-Terry MLE from pairwise match results.');
  lines.push('Mean anchored at 1500. Higher is stronger.');
  lines.push('');
  lines.push('| Rank | Engine | Elo |');
  lines.push('| ---: | --- | ---: |');
  const sorted = [...args.engines].sort((a, b) => elo.get(b)! - elo.get(a)!);
  sorted.forEach((id, i) => {
    lines.push(`| ${i + 1} | ${id} | ${Math.round(elo.get(id)!)} |`);
  });
  lines.push('');

  // Win matrix.
  lines.push("## Win matrix (row vs column, row's match win rate with 95% CI)");
  lines.push('');
  const head = ['vs', ...args.engines].join(' | ');
  const sep = ['---', ...args.engines.map(() => '---')].join(' | ');
  lines.push(`| ${head} |`);
  lines.push(`| ${sep} |`);
  for (const row of args.engines) {
    const cells: string[] = [`**${row}**`];
    for (const col of args.engines) {
      if (row === col) {
        cells.push('—');
        continue;
      }
      // Find the pairing where (a=row,b=col) or (a=col,b=row).
      const direct = pairings.find((p) => p.a === row && p.b === col);
      const inverted = pairings.find((p) => p.a === col && p.b === row);
      let rowWins = 0;
      let decided = 0;
      if (direct) {
        rowWins += direct.aWins;
        decided += direct.aWins + direct.bWins;
      }
      if (inverted) {
        rowWins += inverted.bWins;
        decided += inverted.aWins + inverted.bWins;
      }
      if (decided === 0) {
        cells.push('—');
        continue;
      }
      const p = rowWins / decided;
      const { lo, hi } = wilson95(rowWins, decided);
      cells.push(`${formatPct(p)} (${formatPct(lo)}–${formatPct(hi)})<br/>${rowWins}/${decided}`);
    }
    lines.push(`| ${cells.join(' | ')} |`);
  }
  lines.push('');

  // Per-pairing detail.
  lines.push('## Per-pairing detail');
  lines.push('');
  lines.push(
    '| Pairing | A wins | B wins | Aborted | A pts | B pts | Avg games/match | Avg ½-turns/match | Time |'
  );
  lines.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const p of pairings) {
    const avgGames = (p.totalGames / p.matches).toFixed(1);
    const avgHt = (p.totalHalfTurns / p.matches).toFixed(0);
    lines.push(
      `| ${p.a} vs ${p.b} | ${p.aWins} | ${p.bWins} | ${p.aborted} | ${p.aPoints} | ${p.bPoints} | ${avgGames} | ${avgHt} | ${formatDuration(p.elapsedMs)} |`
    );
  }
  lines.push('');

  // Methodology footer.
  lines.push('## Methodology');
  lines.push('');
  lines.push(
    '- **Match format**: each pairing plays `--matches` matches to `--target` points with the doubling cube enabled. Seats alternate each match to remove first-mover bias.'
  );
  lines.push(
    '- **Cube logic**: each engine uses its own `shouldOfferDouble` / `shouldAcceptDouble` at the start of every turn. Crawford is honoured via the existing `rules/match.ts` helpers.'
  );
  lines.push(
    '- **Dice**: each match seeds an independent mulberry32 PRNG (`seededRng`), derived from `--seed` plus the pairing/match index. A separate PRNG seeds strategy tie-break randomness so cycling seats does not perturb the dice stream.'
  );
  lines.push(
    "- **AI cannot cheat**: strategies receive only the `AIStrategyContext` / `AICubeContext` they receive in the app. They never see the dice RNG, future rolls, or any internal state outside the rules engine's public API."
  );
  lines.push(
    `- **Runaway guard**: a game past ${getRunawayGuardForReport()} half-turns is treated as a draw and the match ends. In a healthy run \`Aborted\` is 0 or near-0.`
  );
  lines.push(
    "- **Confidence intervals**: 95% Wilson score interval on the row engine's match-win proportion."
  );
  lines.push(
    '- **Elo**: ratings are fit by Bradley-Terry MLE from the pairwise win counts (200-500 iterations of gradient ascent). Mean anchored at 1500.'
  );
  lines.push('');
  return lines.join('\n');
}

function getRunawayGuardForReport(): number {
  // Avoid an import cycle: hard-code the same value as the default in
  // tournament.ts. Mirrors `DEFAULT_MAX_HALF_TURNS_PER_GAME`.
  return 400;
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  const rem = s - m * 60;
  if (m < 60) return `${m}m ${rem.toFixed(0)}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${(m - h * 60).toString()}m`;
}

// --- Progress reporter ---------------------------------------------------

function makeProgressReporter(
  totalPairings: number,
  matchesPerPairing: number,
  isTTY: boolean
): {
  start: (pairingIdx: number, a: string, b: string) => void;
  update: (current: number) => void;
  end: (result: PairingResult) => void;
} {
  let pairingLabel = '';
  let lastPrintMs = 0;
  return {
    start(idx, a, b) {
      pairingLabel = `[${idx + 1}/${totalPairings}] ${a} vs ${b}`;
      process.stderr.write(`${pairingLabel} starting (${matchesPerPairing} matches)\n`);
      lastPrintMs = 0;
    },
    update(current) {
      if (!isTTY) {
        // Non-TTY: print a single line every 10% or every 30s.
        const now = Date.now();
        if (
          current === matchesPerPairing ||
          current % Math.max(1, Math.floor(matchesPerPairing / 10)) === 0 ||
          now - lastPrintMs > 30_000
        ) {
          process.stderr.write(`${pairingLabel} match ${current}/${matchesPerPairing}\n`);
          lastPrintMs = now;
        }
      } else {
        const pct = Math.floor((current / matchesPerPairing) * 100);
        process.stderr.write(
          `\r${pairingLabel} match ${current}/${matchesPerPairing} (${pct}%)   `
        );
      }
    },
    end(result) {
      if (isTTY) process.stderr.write('\n');
      const dec = result.aWins + result.bWins;
      const aRate = dec === 0 ? 0 : result.aWins / dec;
      process.stderr.write(
        `${pairingLabel} done: ${result.a} ${result.aWins}-${result.bWins} ${result.b} (${formatPct(aRate)} for ${result.a}) — ${formatDuration(result.elapsedMs)}\n`
      );
    },
  };
}

// --- Main ----------------------------------------------------------------

async function main(): Promise<void> {
  const { args, rawEngines } = parseArgs(process.argv.slice(2));

  // Phase 1: dynamic-import any external strategy files. They self-
  // register (or expose a default/`strategy` export that we register).
  for (const p of args.loadPaths) {
    process.stderr.write(`Loading strategy file: ${p}\n`);
    await loadStrategyFile(p);
  }

  // Phase 2: resolve the engine list against the (now-complete)
  // registry. Default = all built-ins in display order.
  args.engines = rawEngines === null ? [...ALL_STRATEGY_IDS] : resolveEngineList(rawEngines);

  // Generate ordered pairings (one record per unordered pair).
  const pairings: ReadonlyArray<{ a: string; b: string }> = (() => {
    const out: { a: string; b: string }[] = [];
    for (let i = 0; i < args.engines.length; i++) {
      for (let j = i + 1; j < args.engines.length; j++) {
        out.push({ a: args.engines[i]!, b: args.engines[j]! });
      }
    }
    return out;
  })();

  process.stderr.write(
    `Tournament: ${args.engines.length} engines (${args.engines.join(', ')}), ${pairings.length} pairings, ${args.matches} matches each (target ${args.target}). Base seed ${args.seed}.\n`
  );

  const reporter = makeProgressReporter(
    pairings.length,
    args.matches,
    Boolean(process.stderr.isTTY)
  );

  const overallStart = Date.now();
  const results: PairingResult[] = [];
  for (let i = 0; i < pairings.length; i++) {
    const { a, b } = pairings[i]!;
    reporter.start(i, a, b);
    const r = runPairing(a, b, args.matches, args.target, args.seed, i, pairings.length, (cur) =>
      reporter.update(cur)
    );
    reporter.end(r);
    results.push(r);
  }
  const totalElapsed = Date.now() - overallStart;

  const elo = fitElo(args.engines, results);
  const report = buildReport(args, results, elo, totalElapsed);

  mkdirSync(dirname(args.outPath), { recursive: true });
  writeFileSync(args.outPath, report, 'utf8');
  process.stderr.write(`\nReport written to ${args.outPath}\n`);
}

main().catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : String(err);
  process.stderr.write(`Error: ${msg}\n`);
  process.exit(1);
});
