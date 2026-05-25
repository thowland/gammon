# ADR-0020: Doubling cube — slice 1 (mechanics, UI, Crawford), AI auto-accepts

- **Date:** 2026-05-25
- **Status:** Accepted
- **Phase:** 2 (Doubling cube)

## Context

PRD §3.10 calls for the doubling cube in Phase 2, off by default,
with offer / take / drop mechanics, Crawford and post-Crawford
handling, Jacoby for non-match play, and AI cube competence scaling
with difficulty. The Phase 1 placeholder shipped under ADR-0008
(`MatchState.cubeValue: 1` literal, explicit `× cubeValue` in
`applyGameResult`).

The work has been split into two slices:

- **Slice 1 (this ADR)** — cube state, settings toggle, full UI
  (cube glyph, Double button, Take/Drop dialog), Crawford handling,
  human-vs-AI mechanics with the AI as a permissive opponent
  (auto-accepts every double, never offers).
- **Slice 2 (future)** — `chooseCubeAction` on `AIStrategy` with a
  real take/drop/double heuristic per difficulty level.

Splitting this way kept the blast radius of the persistence schema
bump (v6 → v7) bounded to one commit and let the UI be exercised
end-to-end without waiting on the harder AI work.

## Decisions

### 1. `MatchState` widens with four cube fields; schema v6 → v7

```ts
type CubeValue = 1 | 2 | 4 | 8 | 16 | 32 | 64;
type CubeOwner = 'center' | 'white' | 'black';

interface MatchState {
  readonly target: number;
  readonly score: MatchScore;
  readonly cubeValue: CubeValue; // widened from literal 1
  readonly cubeOwner: CubeOwner; // new
  readonly pendingOffer: CubeOffer | null; // new
  readonly isCrawfordGame: boolean; // new
  readonly postCrawford: boolean; // new
}
```

`pendingOffer` is the only piece of _in-flight_ cube state — it
exists during the brief moment between a side dispatching
`OfferDouble` and the recipient dispatching `AcceptDouble` /
`DropDouble`. Modelling the offer as state (rather than as a
synchronous interaction) means the AI driver can react to it via the
same effect that handles other turn-state changes, and the human's
Take/Drop dialog is plain stateless React reading `state.match`.

The cube value type is the closed union `1 | 2 | 4 | 8 | 16 | 32 | 64`
rather than `number` so any code that tries to set the cube to an
illegal value (3, say, or 128) fails typecheck. `nextCubeValue(64)`
returns `64` rather than throwing — the cube is capped, not invalid.

### 2. `Settings.cubeEnabled` is off by default

The user explicitly asked for novice-friendly default. The Double
button only renders when the setting is on, the cube glyph is hidden
on the board, and the reducer rejects `OfferDouble` actions when
`cubeEnabled` is false. Toggling the setting on a fresh game makes
the cube visible immediately; toggling it off mid-game stops new
offers but does not retroactively reset a cube that's already been
turned (rare to do mid-game, and reverting it would lose stake).

### 3. Crawford lives in `MatchState`, not game-level state

Two booleans:

- `isCrawfordGame` — true during the one game where doubling is
  forbidden because a side hit `target - 1`.
- `postCrawford` — true once the Crawford game has been played, for
  the remainder of the match. Doubling is permitted again.

`nextMatchForNewGame(match)` (called by the reducer's `NewGame`
branch when the match is still in progress) advances these:

- If the previous game was the Crawford game → `postCrawford = true`,
  `isCrawfordGame = false`.
- Else if a side is at `target - 1` and the match is not yet
  post-Crawford → `isCrawfordGame = true`.
- Otherwise → both false.

This sits in `match.ts` rather than the reducer because it's a
property of how a match evolves, not of how individual actions are
dispatched. The reducer just calls it.

### 4. The reducer gets three new actions; `RollDice` blocks on pending offers

```ts
| { type: 'OfferDouble' }   // current side-to-move offers
| { type: 'AcceptDouble' }  // recipient accepts
| { type: 'DropDouble' }    // recipient drops (offerer wins stake)
```

Guards on each:

- `OfferDouble` requires `cubeEnabled`, no dice rolled, no pending
  offer, not Crawford, and the active side owns or shares the cube.
- `AcceptDouble` / `DropDouble` require `pendingOffer !== null`.
- `RollDice` is rejected while a pending offer exists. The recipient
  must Take or Drop before play continues.

`DropDouble` ends the game in the same atomic step it clears the
offer: it folds a 1-point `GameResult` for the offerer through
`applyGameResult`, which multiplies by the pre-offer `cubeValue` for
the correct stake. The move log gets `(drop)` (parallel to the
`(resign)` log entry from Sprint 8).

The reducer does **not** know who the human is when deciding
whether an offer is allowed — `canOfferDouble(match, side)` is pure
match-side logic. The UI is responsible for only surfacing the
Double button to the human side; the AI driver dispatches actions
on its own behalf.

### 5. AI driver auto-accepts every offer it receives (slice 1 only)

A new effect in `GameProvider` watches `state.match.pendingOffer`.
When the offer's `offeredBy` matches `state.humanSide` (i.e., the
human offered and the AI is the recipient), it dispatches
`AcceptDouble` immediately. Slice 2 will replace this with a real
cube decision via a new `chooseCubeAction` method on `AIStrategy`.

The AI never _initiates_ a double in slice 1; the `DoubleOfferDialog`
that handles the AI-offers-human case is wired and tested but
dormant during normal play.

Auto-accept is a deliberately permissive policy. It means the human
can always double (and always doubles their winnings on a win), which
makes the cube easy to learn and stress-test. The downside is that a
human who knows what they're doing will rack up doubles unrealistically
fast against the slice-1 AI — slice 2 fixes this.

### 6. Cube glyph IS the Double affordance

The cube renders as a single `<g>` inside the board SVG, painted
after the bar but before the checker overlay (so a tall stack
doesn't occlude it). Position encodes ownership:

- `'white'` → bottom of the bar (white's home side).
- `'black'` → top of the bar.
- `'center'` → **upper-mid bar, above the dice tray**. The bar's
  true vertical centre is occupied by the dice region — both used
  to be pinned to `BOARD_HEIGHT / 2`, which made the centered cube
  paint directly on top of the dice (bug filed 2026-05-25). The
  cube now computes its y relative to `diceTrayHitRect()` with a
  10 px gap, so the constraint is enforced in code and a
  regression test (`Cube.test.tsx` "never overlaps the dice tray")
  pins it for every owner.

The cube is the click target for offering a double — tapping it
dispatches `OfferDouble` when `canOfferDouble(state.match,
humanSide)` is true. We initially shipped a separate "Double" button
in `PrimaryActions`, but it stacked awkwardly on top of the Roll
button in the header strip; folding the action into the cube glyph
removes that layout problem and matches how physical backgammon
sets work (you reach for the cube to offer).

The cube reads game state from context to decide when it's
offerable; when inert, it falls back to `cursor: default` and is
removed from the tab order.

**Layering.** The cube must be painted **after** `BarHitArea`
(which spans the entire bar with `pointer-events: all` to capture
bar-selection clicks). Otherwise SVG paint order puts the bar hit
rect on top and absorbs every cube click — `onPointerDown` never
fires. Bug found 2026-05-25, regression tests in `Board.test.tsx`
("layering regression") exercise the full Board render so a future
re-order can't silently re-introduce the bug. When the cube isn't
offerable it sets `pointer-events: none` so the bar hit area still
receives clicks in the cube's footprint.

### 7. Jacoby rule is deferred

PRD §3.10 mentions Jacoby for single-game (non-match) play. In our
match model, "single-game" maps to a 1-point match — and at
target = 1, any normal win ends the match, so Jacoby's distinctive
case (gammon worth 1 unless cube has been turned) never actually
changes the outcome. We log the analysis here and skip the
implementation rather than add code that does nothing observable.
If a money-play mode is added later (with no target), Jacoby
becomes meaningful and would land here.

### 8. Persistence schema bumps v6 → v7

v6 saves are discarded on load (per the longstanding policy in
`docs/architecture.md`). Migrating cube fields onto an existing v6
blob would be straightforward, but the discard policy is simpler
and there's no "valuable user data" outside the current match.

The persistence shape check in `state/persistence.ts` was widened
to accept any of the seven valid cube values, the three cube
owners, and the new boolean fields.

## Consequences

- The cube feature ships behind a setting that's off by default —
  novice players see no change.
- The Crawford rule is correctly handled in match play.
- The persistence schema is now v7; any v6 saves on disk are
  discarded.
- AI cube competence is still a placeholder — slice 2 needs to land
  before the AI plays a credible cube. Until then, a knowledgeable
  human will reliably win money against the AI when the cube is on.
- The `DoubleOfferDialog` component exists and is tested but doesn't
  appear in normal play yet (no AI offers). When slice 2 lands the
  dialog activates with no changes to the component itself.

## Alternatives considered

- **All-in slice (cube + Crawford + Jacoby + AI competence).** Too
  big for one commit; rejected per user choice.
- **Three slices (plumbing / mechanics+UI / AI).** Extra ceremony
  per commit for limited gain. Rejected.
- **Random AI take/drop with occasional offers.** Considered as a
  placeholder; rejected because it confuses the playtester and
  doesn't model anything realistic. Auto-accept is honest about
  being a placeholder.
- **Cube as a clickable affordance.** Rejected — overloads the
  board's pointer pipeline (which is tuned for moves and drag)
  with cube-specific gestures. The Double button is the affordance.
