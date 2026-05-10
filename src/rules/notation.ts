/**
 * Move notation for Gammon — Sprint 8.
 *
 * Produces a single-line string per turn matching the standard
 * backgammon notation conventions documented below.
 *
 * Convention used by this codebase (ADR-0009):
 *
 *   - Numbered points use 1..24 verbatim (matches the rules-engine
 *     `PointIndex`).
 *   - **Bar entry** uses `25` for white (white plays 24->1, so a bar
 *     re-entry on point 24 is "25/24" — a logical step from the bar
 *     across the wall) and `0` for black (black plays 1->24, so a bar
 *     re-entry on point 1 is "0/1"). This matches the convention used
 *     in published backgammon literature and online clients (XG,
 *     gnubg) where bar entries read as if the bar were the point one
 *     past each side's start.
 *   - **Bear-off** uses the literal string `Off` as the destination
 *     (e.g., `6/Off`).
 *   - **Hits** append a `*` after the destination. With bear-offs that
 *     marker is unreachable (you cannot hit while bearing off because
 *     bear-off destinations are the off-tray, never a point); we still
 *     defensively support `Off*` to keep the encoder pure.
 *   - **Doubles compaction:** when two or more moves share the exact
 *     same `(from, to, hit)` tuple, they are compacted as `from/to(N)`
 *     — e.g., a double-1 that plays 6/5 four times becomes `6/5(4)`.
 *     Mixed-die plays render each move individually (e.g., `8/5 6/5`).
 *   - **Empty turns** (the engine returned no legal play, e.g., a dance
 *     or a roll where no die can be played at all) render as the
 *     literal string `(no play)`.
 *
 * Public API:
 *   - {@link notateTurn} — fold an ordered list of moves into a single
 *     line.
 *
 * Architectural invariants (CLAUDE.md):
 *   - Pure module: no DOM, no React, no `localStorage`, no `window`.
 */

import { type Position, type Side } from './board';
import type { SingleMove } from './moves';

/**
 * Render the destination side of a move into its display token.
 *
 * - Numbered points render as their integer.
 * - `'off'` renders as the literal `Off`.
 * - `'bar'` renders as `Bar` — but no legal move ever has a `'bar'`
 *   destination; included only for completeness so the function is
 *   total.
 */
function tokenForTo(to: Position): string {
  if (to === 'off') return 'Off';
  if (to === 'bar') return 'Bar';
  return String(to);
}

/**
 * Render the source side of a move into its display token.
 *
 * - Numbered points render as their integer.
 * - `'bar'` renders as the side-specific bar number (`25` for white
 *   bar entries; `0` for black).
 * - `'off'` is never a legal source — included only for totality.
 */
function tokenForFrom(from: Position, side: Side): string {
  if (from === 'bar') return side === 'white' ? '25' : '0';
  if (from === 'off') return 'Off';
  return String(from);
}

/** A move + whether it produced a hit. */
interface NotatedMove {
  readonly move: SingleMove;
  readonly hit: boolean;
}

/**
 * Render one move as a token (e.g., `8/5`, `8/5*`, `25/22*`, `6/Off`).
 *
 * `side` is needed only to distinguish black's bar entries (which use
 * `0` as their source) from white's (which use `25`).
 */
function tokenFor(side: Side, move: SingleMove, hit: boolean): string {
  const from = tokenForFrom(move.from, side);
  const to = tokenForTo(move.to);
  return `${from}/${to}${hit ? '*' : ''}`;
}

/**
 * Notate a turn.
 *
 * `moves` and `hits` are parallel arrays; `hits[i]` is `true` iff
 * `moves[i]` produced a hit. The caller is expected to know this from
 * the rules engine's `applySingleMove` return value (see
 * `rules/turnPlay.ts`); the reducer that builds the move-log entry
 * accumulates the boolean as it dispatches each move.
 *
 * Returns a single-line string. Empty `moves` -> `(no play)` so the
 * UI's move log doesn't render a blank line for forfeit turns.
 */
export function notateTurn(
  moves: ReadonlyArray<SingleMove>,
  side: Side,
  hits: ReadonlyArray<boolean>
): string {
  if (moves.length === 0) return '(no play)';
  const decorated: NotatedMove[] = moves.map((m, i) => ({
    move: m,
    hit: hits[i] ?? false,
  }));
  // Compact identical (from, to, hit) tuples into N-multipliers.
  // Identity is computed on the *rendered* token so a `8/5*` and `8/5`
  // are NOT compacted together (the hit decoration matters).
  const groups: Array<{ token: string; count: number }> = [];
  for (const nm of decorated) {
    const token = tokenFor(side, nm.move, nm.hit);
    const last = groups[groups.length - 1];
    if (last && last.token === token) {
      last.count += 1;
    } else {
      groups.push({ token, count: 1 });
    }
  }
  return groups.map((g) => (g.count > 1 ? `${g.token}(${g.count})` : g.token)).join(' ');
}
