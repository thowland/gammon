/**
 * Stable per-checker slot identity for the SVG board (ADR-0015).
 *
 * The canonical pure board model (`src/rules/board.ts`) describes the
 * world by *position counts*: "point 24 has 2 white checkers." It does
 * NOT track per-checker identity — backgammon doesn't need it for legal
 * play. The UI, however, needs identity to drive smooth CSS transitions
 * on `transform`. Without identity, when the board state changes such
 * that a checker leaves one parent and joins another, React unmounts
 * the source-position group and mounts a new destination-position group
 * — the new SVG element starts at the destination with no transition
 * origin, so the move appears as a teleport.
 *
 * This module owns the UI-side mapping from checker identity to current
 * position. It is pure (no React, no DOM, no localStorage) so it can be
 * unit-tested without the React render cycle, but it lives under
 * `src/ui/` because slot identity is a presentation concern. The pure
 * rules engine has no business knowing about it.
 *
 * **Slot identity scheme.** Each side has 15 stable identities, named
 * `${side}-${i}` for `i` in `[0, 14]`. The same identity tracks the
 * same physical disc through its entire game lifetime. Identities are
 * never recycled — a checker borne off keeps its identity (it just
 * sits in the off-tray slot for the rest of the game).
 *
 * **Initial assignment** walks the board in a deterministic canonical
 * order (points 1..24, then bar, then off) and pops slots from each
 * side's pool in order. Tests rely on this order.
 *
 * **Update via diff.** Between renders, exactly one checker per side
 * has changed position (a single `MoveChecker` dispatch) — possibly
 * with a hit-induced move on the opposing side. The diff finds the
 * loser/gainer pair on each side and updates the slot whose position
 * matches the loser to the gainer's position.
 */

import type { Board, Position, Side } from '../rules/board';

/** Per-side total checkers. */
export const CHECKERS_PER_SIDE = 15;

/** A stable identity for one physical checker disc. */
export type SlotId = `${Side}-${number}`;

export interface Slot {
  readonly id: SlotId;
  readonly side: Side;
  readonly position: Position;
  /**
   * Index of this checker within its current position's stack, counting
   * from the bottom (the wide-base end of the triangle, or the bottom
   * of the bar/off column).
   */
  readonly stackIndex: number;
}

export type Slots = ReadonlyArray<Slot>;

const ALL_POINTS: ReadonlyArray<
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16
  | 17
  | 18
  | 19
  | 20
  | 21
  | 22
  | 23
  | 24
> = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24];

/**
 * Build a fresh `Slots` array from a board, in canonical order.
 *
 * Used on the very first render and on any "reset to fresh state"
 * (`NewGame` / `NewMatch` / hydration from `localStorage`). Walks
 * positions in canonical order and pops slot ids `${side}-0`,
 * `${side}-1`, ... in order, one per checker found.
 *
 * Canonical order: points 1..24 in ascending order, then `'bar'`, then
 * `'off'`. Within a position, the i-th slot encountered receives
 * stackIndex `i`. The order is documented so tests can rely on it.
 */
export function buildInitialSlots(board: Board): Slots {
  const slots: Slot[] = [];
  const counters: Record<Side, number> = { white: 0, black: 0 };

  const placeAt = (position: Position, side: Side, count: number): void => {
    for (let i = 0; i < count; i++) {
      const id: SlotId = `${side}-${counters[side]}` as SlotId;
      counters[side] += 1;
      slots.push({ id, side, position, stackIndex: i });
    }
  };

  for (const idx of ALL_POINTS) {
    const p = board.points[idx];
    if (!p || p.count === 0 || p.side === null) continue;
    placeAt(idx, p.side, p.count);
  }
  // Bar: white first then black for determinism.
  placeAt('bar', 'white', board.bar.white);
  placeAt('bar', 'black', board.bar.black);
  // Off: white first then black.
  placeAt('off', 'white', board.off.white);
  placeAt('off', 'black', board.off.black);

  return slots;
}

/** Per-side, per-position checker counts derived from the slots map. */
function tallyByPosition(slots: Slots): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of slots) {
    const k = keyOf(s.side, s.position);
    out.set(k, (out.get(k) ?? 0) + 1);
  }
  return out;
}

function keyOf(side: Side, pos: Position): string {
  return `${side}|${String(pos)}`;
}

/** Per-side, per-position counts read off a {@link Board}. */
function tallyBoard(board: Board, side: Side): Map<Position, number> {
  const out = new Map<Position, number>();
  for (const idx of ALL_POINTS) {
    const p = board.points[idx];
    if (!p || p.count === 0 || p.side !== side) continue;
    out.set(idx, p.count);
  }
  if (board.bar[side] > 0) out.set('bar', board.bar[side]);
  if (board.off[side] > 0) out.set('off', board.off[side]);
  return out;
}

/**
 * Detect, per side, the (loser, gainer) pair between the slots' implied
 * board and the supplied next `board`. Returns `null` for that side if
 * no movement happened. Throws if the change is structurally impossible
 * (multiple losers, multiple gainers, etc.) — this should never happen
 * because the reducer dispatches one `MoveChecker` per render.
 */
interface SideDiff {
  readonly loser: Position;
  readonly gainer: Position;
}

function diffSide(slots: Slots, nextBoard: Board, side: Side): SideDiff | null {
  // Current per-side counts implied by the slots.
  const cur = new Map<Position, number>();
  for (const s of slots) {
    if (s.side !== side) continue;
    cur.set(s.position, (cur.get(s.position) ?? 0) + 1);
  }
  const next = tallyBoard(nextBoard, side);

  const losers: Position[] = [];
  const gainers: Position[] = [];
  // Union of keys.
  const keys = new Set<Position>([...cur.keys(), ...next.keys()]);
  for (const k of keys) {
    const a = cur.get(k) ?? 0;
    const b = next.get(k) ?? 0;
    if (a > b) {
      // Could be loser by `a - b` checkers.
      for (let i = 0; i < a - b; i++) losers.push(k);
    } else if (b > a) {
      for (let i = 0; i < b - a; i++) gainers.push(k);
    }
  }

  if (losers.length === 0 && gainers.length === 0) return null;
  if (losers.length !== 1 || gainers.length !== 1) {
    // Multiple deltas in one render — fall back to "no diff" so the
    // caller can re-derive from scratch. This shouldn't happen in
    // practice (one MoveChecker per render) but keeps the function
    // total in the face of unexpected jumps (e.g. NewGame reset).
    return null;
  }
  return { loser: losers[0]!, gainer: gainers[0]! };
}

/**
 * Update slots given a new `board`. Returns the new {@link Slots}
 * value (referentially identical to the input when the board produced
 * the same per-side, per-position tallies — saves React renders).
 *
 * Algorithm:
 *
 * 1. For each side, compute the (loser, gainer) pair against the new
 *    board. If both sides have no diff, return the input.
 * 2. If either side's diff has multiple losers/gainers (e.g. a
 *    NewGame reset), fall back to {@link buildInitialSlots} on the new
 *    board — re-derive from scratch.
 * 3. Otherwise, for each side with a diff:
 *    - Find the slot whose `(side, position)` matches `(side, loser)`
 *      and has the highest `stackIndex` (the top of the stack — the
 *      one being lifted off).
 *    - Move it to `gainer`, with `stackIndex` equal to the count of
 *      slots already at `(side, gainer)`.
 *    - Decrement the stackIndex of any slot at `(side, loser)` whose
 *      stackIndex was above the moved one (none if we always picked
 *      the top — defensive to keep stack ordering stable).
 *
 * **Hits.** When white moves to a point holding a single black checker,
 * the rules engine applies the hit atomically: white now owns the point
 * (one white there), black has +1 on the bar. Both deltas appear in one
 * render. Each side's diff finds its own (loser, gainer); the white
 * diff's gainer matches the black diff's loser, and they are updated
 * independently.
 */
export function updateSlots(slots: Slots, nextBoard: Board): Slots {
  const wDiff = diffSide(slots, nextBoard, 'white');
  const bDiff = diffSide(slots, nextBoard, 'black');
  if (!wDiff && !bDiff) {
    // Possible no-op or possible "rebuild from scratch" (multiple deltas).
    // Detect rebuild by comparing side-level tallies.
    if (slotsMatchBoard(slots, nextBoard)) return slots;
    return buildInitialSlots(nextBoard);
  }
  // If either diff is suspicious (e.g., losses without gains and the
  // tallies don't match), rebuild.
  if (
    (wDiff === null && hasSideDeltas(slots, nextBoard, 'white')) ||
    (bDiff === null && hasSideDeltas(slots, nextBoard, 'black'))
  ) {
    return buildInitialSlots(nextBoard);
  }

  let next: Slot[] = slots.slice();
  if (wDiff) next = moveOne(next, 'white', wDiff.loser, wDiff.gainer);
  if (bDiff) next = moveOne(next, 'black', bDiff.loser, bDiff.gainer);

  // Sanity: do the resulting slots agree with the board? If not, rebuild.
  if (!slotsMatchBoard(next, nextBoard)) return buildInitialSlots(nextBoard);
  return next;
}

function hasSideDeltas(slots: Slots, board: Board, side: Side): boolean {
  const cur = new Map<Position, number>();
  for (const s of slots) {
    if (s.side !== side) continue;
    cur.set(s.position, (cur.get(s.position) ?? 0) + 1);
  }
  const next = tallyBoard(board, side);
  const keys = new Set<Position>([...cur.keys(), ...next.keys()]);
  for (const k of keys) {
    if ((cur.get(k) ?? 0) !== (next.get(k) ?? 0)) return true;
  }
  return false;
}

function slotsMatchBoard(slots: Slots, board: Board): boolean {
  const tally = tallyByPosition(slots);
  // White and black per position.
  for (const idx of ALL_POINTS) {
    const p = board.points[idx];
    const w = tally.get(keyOf('white', idx)) ?? 0;
    const b = tally.get(keyOf('black', idx)) ?? 0;
    if (!p || p.count === 0) {
      if (w !== 0 || b !== 0) return false;
      continue;
    }
    if (p.side === 'white' && (w !== p.count || b !== 0)) return false;
    if (p.side === 'black' && (b !== p.count || w !== 0)) return false;
  }
  if ((tally.get(keyOf('white', 'bar')) ?? 0) !== board.bar.white) return false;
  if ((tally.get(keyOf('black', 'bar')) ?? 0) !== board.bar.black) return false;
  if ((tally.get(keyOf('white', 'off')) ?? 0) !== board.off.white) return false;
  if ((tally.get(keyOf('black', 'off')) ?? 0) !== board.off.black) return false;
  return true;
}

/**
 * Move one slot (the top of the source stack on `side`) from `from`
 * to `to`. Returns a new slot array with `stackIndex` values
 * normalised so each (side, position) column has slots numbered
 * 0, 1, ... contiguously from the bottom.
 */
function moveOne(slots: ReadonlyArray<Slot>, side: Side, from: Position, to: Position): Slot[] {
  // Find the highest-stackIndex slot at (side, from).
  let topIdx = -1;
  let topStack = -1;
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i]!;
    if (s.side !== side) continue;
    if (s.position !== from) continue;
    if (s.stackIndex > topStack) {
      topStack = s.stackIndex;
      topIdx = i;
    }
  }
  if (topIdx === -1) return slots.slice();

  // Count slots currently at (side, to) — that's the new stackIndex.
  let toCount = 0;
  for (const s of slots) {
    if (s.side === side && s.position === to) toCount += 1;
  }

  const next: Slot[] = slots.slice();
  next[topIdx] = {
    id: slots[topIdx]!.id,
    side,
    position: to,
    stackIndex: toCount,
  };
  return next;
}
