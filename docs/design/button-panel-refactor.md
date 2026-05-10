# Button & Panel Refactor — Design Spec

**Status:** Design (pre-implementation)
**Author:** UX
**Date:** 2026-05-09
**Implements:** restructuring of `Controls.tsx`, `Scoreboard.tsx`, `MoveLog.tsx`, `PipCount.tsx`, and the `App.tsx` shell.
**Does not touch:** the SVG board (`Board.tsx`, `Point.tsx`, `Bar.tsx`, `OffTray.tsx`, `Checker.tsx`, `DiceTray.tsx`, `layout.ts`, `BoardDefs.tsx`), the modals (`SettingsPanel`, `RulesHelp`, `ResignDialog`), the `GameOverPanel`, or the rules/AI/state/dice layers.

This document is for the implementing engineer. Every measurement is concrete; every state rule is enumerated. Where a choice could plausibly be made differently, the chosen option is justified in a short paragraph after the decision so a future contributor doesn't have to re-derive it.

---

## 0. Goals and non-goals

**Goals**

1. Make Roll and Done unmistakably the primary controls. They're used dozens of times per turn and currently sit in a wrap-flex row alongside a "?" help button, indistinguishable.
2. Surface "whose turn is it" prominently. Currently buried mid-column behind the difficulty selector.
3. De-clutter the right column to a clean, predictable top-to-bottom read: turn → score → pips → move log.
4. Move rarely-used actions (Resign, Settings, Help, Show Moves toggle, Undo, Reset Turn, New Match, Stats) into a single hamburger menu. They need to exist; they don't need to occupy permanent screen real estate.
5. Single canonical layout. No layout selector setting.

**Non-goals**

- New colours or a new theme. Use `traditionalColors` from `src/themes/traditional.ts` only.
- Touching `src/ui/layout.ts` or the SVG `viewBox`. The board's geometry is unchanged.
- New modals. The hamburger dropdown is the only new affordance.
- Phone form-factor support. iPad ≥ 1024 wide and desktop ≥ 1280 wide are the only supported landscapes (PRD §2). Portrait letterboxes — no rearrangement.

---

## A. ASCII wireframes

The existing `.gammon-stage-inner` grid is `auto / 1fr` rows × `3fr / 1fr` columns with `header` spanning the top. We introduce a **second header row** ("primary actions strip") that sits between the page heading and the board+side area. The board column gets the strip; the right column gets the hamburger icon as its top element.

### A.1 Desktop (≥ 1280 wide) — Closed state

```
+========================================================================================================+
|                                          Gammon (page heading)                                         |  18px
+========================================================================================================+
|                                                                              [≡]  Menu (44x44)         |  56px
|                                                                                                        |  primary-actions
|                       +--------------+    +--------------+                                             |  strip + menu icon
|                       |    Roll      |    |    Done      |                                             |
|                       +--------------+    +--------------+                                             |
|                            120x56            120x56                                                    |
+========================================================================================================+
|                                                          |                                             |
|                                                          |   +---------------------------------+       |
|                                                          |   |       YOUR TURN                 |       |  turn indicator
|                                                          |   +---------------------------------+       |  (~64 px)
|                                                          |                                             |
|                                                          |   +---------------------------------+       |
|                                                          |   |  Match to 7   White 3   Black 5 |       |  scoreboard
|                                                          |   +---------------------------------+       |  (~52 px)
|                                                          |                                             |
|                                                          |   +---------------------------------+       |
|                                                          |   |  Pip   White 167   Black 167    |       |  pip count
|                                                          |   +---------------------------------+       |  (~36 px)
|                          BOARD (SVG, unchanged)          |                                             |
|                                                          |   +---------------------------------+       |
|                            viewBox 0 0 900 600           |   | Move log                        |       |
|                            preserveAspectRatio default   |   |                                 |       |
|                                                          |   |  1.  31:  8/5 6/5               |       |  move log
|                                                          |   |  2.  52:  24/22 13/8            |       |  scrollable
|                                                          |   |  3.  64:  24/18 13/9            |       |  fills
|                                                          |   |  4.  41:  ...                   |       |  remaining
|                                                          |   |   ...                           |       |  height
|                                                          |   |                                 |       |
|                                                          |   |     (auto-scrolls to newest)    |       |
|                                                          |   +---------------------------------+       |
|                                                          |                                             |
+========================================================================================================+
   ~3fr (board)                                                ~1fr (right column, min 260px)
```

### A.2 iPad landscape (1024–1279 wide) — Closed state

Same structural layout, narrower. Right column tightens to `min-width: 240px`. The primary-actions strip drops to **48 px tall** and Roll/Done buttons drop to **112×48** (still meeting the 44×44 touch minimum). The board scales down with the column. Nothing rearranges.

```
+================================================================================================+
|                                       Gammon                                                   |  16px
+================================================================================================+
|                                                                          [≡]  44x44            |  48px
|                  +-----------+   +-----------+                                                 |
|                  |   Roll    |   |   Done    |                                                 |
|                  +-----------+   +-----------+                                                 |
|                      112x48          112x48                                                    |
+================================================================================================+
|                                                       |                                        |
|                                                       |  +--------------------------+          |
|                                                       |  |       YOUR TURN          |          |
|                                                       |  +--------------------------+          |
|                                                       |  +--------------------------+          |
|                                                       |  | Match 7  W 3  B 5        |          |
|                  BOARD (SVG, unchanged)               |  +--------------------------+          |
|                                                       |  +--------------------------+          |
|                                                       |  | Pip W 167 / B 167        |          |
|                                                       |  +--------------------------+          |
|                                                       |  +--------------------------+          |
|                                                       |  | Move log (scrolls)       |          |
|                                                       |  | 1. 31: 8/5 6/5           |          |
|                                                       |  | ...                      |          |
|                                                       |  +--------------------------+          |
+================================================================================================+
```

### A.3 Hamburger menu — Open state (overlay anchored to its trigger)

The dropdown is a **floating panel** positioned directly under the icon, anchored top-right of the right column. It overlays the right column's content (board area is undisturbed). It closes on Escape, click outside, click on the icon again, or selection of a menu item that dispatches a one-shot action (Undo, Reset Turn, New Match, Resign trigger). Toggle items (Show Moves) keep the menu open so the user can see the toggle state change.

```
                                                                              [≡]  ← icon shows
                                                                              v       open state
                                                                  +-----------------------------+
                                                                  |  TURN                       |  group label, 11px
                                                                  |  Undo last die        ⌫     |  44px tall
                                                                  |  Reset turn           ↺     |  44px
                                                                  |  Show moves           [on]  |  44px (toggle)
                                                                  |-----------------------------|
                                                                  |  GAME                       |
                                                                  |  Resign                ⚑    |
                                                                  |  New match            ⊕     |
                                                                  |-----------------------------|
                                                                  |  MORE                       |
                                                                  |  Settings              ⚙    |
                                                                  |  Rules help            ?    |
                                                                  |  Stats                 ▤    |
                                                                  +-----------------------------+
                                                                       ~280px wide
```

The menu is **non-modal** — it does not dim the page background. (Modals are reserved for Settings, Rules Help, Resign confirm, and Game Over.) Focus traps inside the menu while it's open via the existing `useFocusTrap` (Sprint 10).

**Why the icon lives top-right of the right column, not in the page header.** Three reasons.

1. The page header (`gammon-heading`) is a centred decorative title — Gammon, in serif, with low contrast. Cramming an icon into it would either off-centre the title or need its own grid cell; neither is good. The right column's natural top-right is empty space and is exactly where mobile/tablet conventions place a hamburger.
2. Affinity. The menu's contents are right-column-adjacent (turn-control, game-control). Placing the trigger near the things it controls reduces eye travel.
3. Anchoring. The dropdown opens directly below the icon; if the icon were over the board, the dropdown would need to overlay either the board or the right column. Right column anchoring keeps the board pristine.

---

## B. Sizing and spacing

All values are concrete pixel measurements. Touch targets are ≥ 44×44 (PRD §3.9, iPad spec).

### B.1 Primary-actions strip (above the board)

| Property                   | Desktop ≥ 1280 | iPad 1024–1279 | Notes                                                               |
| -------------------------- | -------------- | -------------- | ------------------------------------------------------------------- |
| Strip height               | 56 px          | 48 px          | The whole row, including padding.                                   |
| Strip padding (top/bottom) | 4 px           | 4 px           | Tight — the buttons themselves carry their own visual weight.       |
| Strip horizontal alignment | centred        | centred        | Above the board column, not the right column.                       |
| Roll button — width        | 120 px         | 112 px         |                                                                     |
| Roll button — height       | 56 px          | 48 px          | Both ≥ 44 px touch target.                                          |
| Done button — width        | 120 px         | 112 px         | Same as Roll. Side-by-side, never stacked.                          |
| Done button — height       | 56 px          | 48 px          | Same as Roll.                                                       |
| Gap between Roll and Done  | 16 px          | 12 px          | Space prevents accidental press of the wrong one when hovering.     |
| Button border-radius       | 8 px           | 8 px           | Slightly more pronounced than the side panel's 6 px to distinguish. |
| Button font size           | 18 px          | 17 px          | Bigger than secondary controls (which were 12 px).                  |
| Button font weight         | 600            | 600            | `--gammon-font-sans` (PRD §3.8 — system stack).                     |

**Why same-size, side-by-side and never stacked.** They're mutually exclusive in any given moment (Roll is enabled only at turn start when `dice === null`; Done is enabled only after dice are placed). Showing them at equal weight side-by-side has two virtues: (1) the player's eyes always look in the same place for "the one I press"; (2) the disabled-but-visible partner reinforces the turn-flow mental model ("after Roll comes Done"). Stacking would waste vertical room above the board for no benefit.

**Why `120×56` rather than the bare 44×44 minimum.** The buttons are the most-pressed elements in the entire app. Generous size is a usability investment; 56 px is just under the height of a standard browser bookmark bar — comfortable, not gargantuan. 120 px width gives the labels room to breathe at 18 px and accommodates a hypothetical localisation (e.g., Italian "Tira il dado" would not fit at 88 px).

### B.2 Hamburger icon

| Property                   | Value                                 |
| -------------------------- | ------------------------------------- |
| Hit-target width × height  | 44 × 44                               |
| Visible icon glyph size    | 24 × 24                               |
| Position                   | top-right of `.gammon-side`           |
| Padding around icon        | 10 px symmetrical (44 - 24 = 20, ÷ 2) |
| Border-radius (focus ring) | 6 px                                  |
| Aria label (closed)        | "Open menu"                           |
| Aria label (open)          | "Close menu"                          |
| Aria-expanded              | reflects open state                   |
| Aria-haspopup              | "menu"                                |
| Aria-controls              | id of the dropdown panel              |

The icon is **three horizontal bars** rendered as an inline SVG (`<svg width="24" height="24" viewBox="0 0 24 24">` with three `<rect>`s). When open, the icon **does not change to an X**. The aria-expanded state and the visible dropdown communicate the open state; toggling the glyph adds visual churn without information.

### B.3 Right column

| Property                    | Desktop                                                                                                            | iPad   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------ |
| Min width                   | 260 px                                                                                                             | 240 px |
| Max width                   | 320 px                                                                                                             | 280 px |
| Existing grid declaration   | `grid-template-columns: minmax(0, 3fr) minmax(220px, 1fr);` — bump the min from 220 to 260 (desktop) / 240 (iPad). |
| Padding inside each section | 10 px (vertical) × 12 px (horizontal)                                                                              |
| Gap between sections        | 8 px (was 8 px — unchanged)                                                                                        |

### B.4 Section heights (right column)

| Section                       | Height               | Notes                                                         |
| ----------------------------- | -------------------- | ------------------------------------------------------------- |
| Hamburger row                 | 44 px                | Icon-only, right-aligned.                                     |
| Turn indicator                | 64 px                | Larger than scoreboard so the player's eye snaps to it first. |
| Scoreboard                    | 52 px                | Single row of text, 16 px font.                               |
| Pip count                     | 36 px                | Single row, 14 px tabular numerals.                           |
| Move log                      | flex: 1 (fills rest) | Min 200 px, no max — grows with viewport.                     |
| Vertical gap between sections | 8 px                 |                                                               |

Stack budget at 800 vh (the design ratio): roughly `48 (heading) + 56 (primary actions) + 8 + 44 + 8 + 64 + 8 + 52 + 8 + 36 + 8 + (≥ 200 move log) + 12 (pad) ≈ 552 px above + log`. Move log gets ~250 px on a 720-px iPad inner-stage.

### B.5 Move log

| Property                 | Value                                                    |
| ------------------------ | -------------------------------------------------------- |
| Inner scrolling area min | 200 px                                                   |
| Inner scrolling area max | none — `flex: 1` (fills column)                          |
| Entry padding            | 4 px vertical × 0 horizontal (matches current)           |
| Entry font size          | 13 px tabular numerals                                   |
| Border between entries   | existing 1 px `rgba(216,197,160,0.08)`                   |
| Auto-scroll trigger      | new entry appended → scroll to bottom                    |
| ARIA                     | preserve `aria-live="polite"` from current `MoveLog.tsx` |

**Newest entry at the bottom.** Per ADR-0009 and the existing component contract; matches a paper score sheet. Auto-scroll-to-bottom on new entry is required because the log otherwise stays pinned at entry 1 and the player has to scroll.

### B.6 Spacing summary (CSS custom properties, recommended)

The implementing engineer should add these to `:root` in `styles.css`. Names mirror `--gammon-anim-*` precedent.

```css
--gammon-space-xs: 4px;
--gammon-space-sm: 8px;
--gammon-space-md: 12px;
--gammon-space-lg: 16px;

--gammon-primary-button-w: 120px;
--gammon-primary-button-h: 56px;
--gammon-primary-button-w-ipad: 112px;
--gammon-primary-button-h-ipad: 48px;

--gammon-hamburger-size: 44px;
--gammon-side-min-width: 260px;
--gammon-turn-indicator-h: 64px;
```

Use a `@media (max-width: 1279px)` block to swap the iPad sizes — keeps the design ratio tidy.

---

## C. State and visibility rules

For each interactive element below: when it's **enabled**, **disabled**, or **hidden** (rendered but not in the DOM, or `display: none`).

**Common predicates** (re-derived from `Controls.tsx`'s current logic):

```
isHumanTurn   = state.sideToMove === state.humanSide
gameOver      = state.gameResult !== null
diceRolled    = state.dice !== null
inTurn        = state.turnSnapshots.length >= 2
canExtend     = canExtendTurn(state)        // imported from src/state/game.ts
```

### C.1 Roll button

| Condition                                                | Result  |
| -------------------------------------------------------- | ------- | --------- | ------ |
| `!diceRolled && isHumanTurn && !gameOver`                | enabled |
| `diceRolled                                              |         | gameOver` | hidden |
| `!isHumanTurn` (AI's turn or AI thinking) && `!gameOver` | hidden  |

**Why hidden, not disabled.** Disabled is for "you can't do this _yet_ in this turn-state but the affordance still applies". Once the dice are rolled, Roll has no future relevance until the next turn. Showing it disabled adds visual noise. (Done sits in the same slot, so the slot is never visually empty.)

### C.2 Done button

| Condition                                              | Result                                            |
| ------------------------------------------------------ | ------------------------------------------------- |
| `diceRolled && !canExtend && isHumanTurn && !gameOver` | enabled                                           |
| `diceRolled && canExtend && isHumanTurn && !gameOver`  | shown, disabled (player must finish placing dice) |
| `!diceRolled` or `!isHumanTurn` or `gameOver`          | hidden                                            |

**Disabled-but-visible during dice placement** is the right call: it's a permanent reminder of what the player is heading toward ("Done after I place these dice"). When Roll is showing, Done is hidden; when Done starts showing, it's disabled until the placement is done; then it becomes the obvious next press.

### C.3 Hamburger icon

Always visible, always enabled. It's the only entry point to half the app's actions; it can't be conditional. When `gameOver` is true, individual menu items disable per the rules below — the icon itself remains live so the player can still open Settings or start a new match.

### C.4 Hamburger menu items

#### Group: TURN (in-turn actions)

| Item          | Enabled when                             | Disabled when | Notes                                                                                                                                                                      |
| ------------- | ---------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Undo last die | `inTurn && isHumanTurn && !gameOver`     | otherwise     | dispatches `UndoMove`. Closes menu.                                                                                                                                        |
| Reset turn    | `inTurn && isHumanTurn && !gameOver`     | otherwise     | dispatches `ResetTurn`. Closes menu.                                                                                                                                       |
| Show Moves    | `diceRolled && isHumanTurn && !gameOver` | otherwise     | toggle. Item label flips: "Show Moves" / "Hide Moves". `aria-pressed` reflects state. **Does not close menu** (toggle items keep menu open so user sees the state change). |

#### Group: GAME (game-level actions)

| Item      | Enabled when | Disabled when | Notes                                                                                                                                                                                                                                                                                                                                                                                           |
| --------- | ------------ | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resign    | `!gameOver`  | `gameOver`    | opens existing `ResignDialog` modal. Closes menu (modal opens).                                                                                                                                                                                                                                                                                                                                 |
| New match | always       | never         | dispatches `NewMatch`. Closes menu. (Note: existing reducer has `NewGame` for in-progress and `NewMatch` for full reset — the menu item should call the user-facing "start a new match" semantics, which is `NewMatch`. The existing "New Game" button which currently appears in `Controls.tsx` is **removed** — it was a developer convenience and is replaced by "New match" from the menu.) |

#### Group: MORE (meta)

| Item       | Enabled | Notes                                                                                                                                                                                                                                                     |
| ---------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Settings   | always  | opens existing `SettingsPanel` modal. Closes menu (modal opens).                                                                                                                                                                                          |
| Rules help | always  | opens existing `RulesHelp` modal. Closes menu (modal opens).                                                                                                                                                                                              |
| Stats      | always  | **opens the Settings modal scrolled to the Stats section.** This avoids creating a new modal (constraint). The implementation passes a `defaultSection: 'stats'` prop or uses an `id="settings-stats"` anchor and scrolls into view on open. Closes menu. |

**Stats placement rationale.** The constraint says "no new modals." The existing Settings modal already has a Stats section. Treating "Stats" as a deep-link into Settings honours the constraint and gives the player a one-click route from the menu to where stats live. The alternative — a "Stats" item that opens Settings without scrolling — is a worse UX because the player has to find the section themselves.

### C.5 Difficulty selector and Match-length selector

**Removed from the main UI entirely.** They live only in the Settings modal (which already has them — see `SettingsPanel.tsx` lines 90–123).

The duplicate copies in `Controls.tsx` (lines 167–205) are deleted. The Settings modal's existing match-length disable rule (`state.match.score.white !== 0 || state.match.score.black !== 0`) carries over unchanged.

### C.6 Side-to-move text (`<span className="side-to-move">`)

Removed from `Controls.tsx`. Replaced by the new dedicated **Turn Indicator** section (see §E).

### C.7 AI-thinking text (`<span className="ai-thinking">`)

Removed from `Controls.tsx`. Folded into the Turn Indicator's content (§E).

### C.8 Danced notice

Currently in `Controls.tsx` lines 206–214. Move it to a small line **inside the Turn Indicator** when `state.lastTurnDanced !== null`. It's a turn-state piece of information; it belongs with the turn indicator.

---

## D. Hamburger menu spec

### D.1 Trigger and open/close behaviour

| Trigger                             | Behaviour                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------ |
| Click / tap on icon                 | toggle open ↔ closed                                                           |
| Enter or Space on focused icon      | toggle open ↔ closed                                                           |
| Escape (anywhere while open)        | close, return focus to icon                                                    |
| Click outside the dropdown panel    | close, return focus to icon                                                    |
| Click on a one-shot action item     | dispatch action, close menu, return focus to icon                              |
| Click on a toggle item (Show Moves) | dispatch toggle, **do not close** menu                                         |
| Click on an item that opens a modal | open modal, close menu, **focus moves to modal** (modal owns focus from there) |

**Why click-outside-to-close.** Standard hamburger pattern. Without it, the menu blocks the player from interacting with the board while open without a visible "close" affordance. The icon-toggle covers explicit close; outside-click covers implicit close.

### D.2 Visual design

Wood-veneer panel matching the side panel surfaces. Reuse the existing token:

```css
background: linear-gradient(180deg, rgba(40, 30, 18, 0.92), rgba(20, 14, 8, 0.92));
border: 1px solid rgba(216, 197, 160, 0.3);
border-radius: 6px;
box-shadow: 0 6px 20px rgba(0, 0, 0, 0.55);
padding: 4px 0; /* group dividers handle inner spacing */
```

(0.92 alpha rather than the 0.7 of the side panels — the menu sits above the page, not flush with it; it needs to read as a separate surface.)

### D.3 Menu item layout

```
+-------------------------------------+
|  [icon  20x20]  Label          ⌘K   |  44px tall, 12px horizontal pad
+-------------------------------------+
```

Per item:

| Property           | Value                                                      |
| ------------------ | ---------------------------------------------------------- |
| Height             | 44 px (touch target floor)                                 |
| Horizontal padding | 12 px                                                      |
| Icon size          | 20 × 20 (optional — see D.4)                               |
| Gap icon → label   | 12 px                                                      |
| Label font         | 14 px, sans, weight 500                                    |
| Label colour       | `#f0e6d2` (matches existing `color` token in `styles.css`) |
| Hover background   | `rgba(244, 211, 94, 0.10)` (warm-gold tint, theme-aligned) |
| Active background  | `rgba(244, 211, 94, 0.20)`                                 |
| Disabled           | opacity 0.45, pointer-events none, `aria-disabled="true"`  |
| Focus ring         | inherits `:focus-visible` from existing global style       |

### D.4 Icons

**Pick text-only.** Reasons:

1. The constraint says "icon (optional — pick from text-only if simpler)". Simpler wins.
2. Icons would need to be sourced/drawn (no library is in the project — see ADR-0011 about avoiding extra deps). A consistent icon set for "Undo last die", "Reset turn", "Show Moves", "Resign", "New match", "Settings", "Rules help", "Stats" is non-trivial.
3. Text-only menus read faster on first encounter than icon-prefixed ones; familiarity grows after one or two uses.

The wireframe in §A.3 shows icons only for visual orientation in this document. **The implementation should ship without icons.**

If a future contributor wants icons, the menu's left padding has 12 px to play with — adding `[20×20] [12 px gap]` later does not require a layout change.

### D.5 Group dividers

Three groups, separated by 1 px horizontal rules with the same border tone as the panel border:

```
border-top: 1px solid rgba(216, 197, 160, 0.18);
margin: 4px 0;
```

Group labels (`TURN`, `GAME`, `MORE`) are optional — they help on first use, add visual weight. Render them at:

```
font-size: 11px;
font-weight: 600;
letter-spacing: 0.08em;
text-transform: uppercase;
color: #b8a880;        /* matches the .move-log-turn token */
padding: 8px 12px 4px;
```

Group labels are visually distinct (smaller, lighter), so they don't read as items. Screen readers should treat each group as a `role="group"` with the label as `aria-label`.

### D.6 ARIA / keyboard

- Wrapper element: `role="menu"`, `aria-label="Application menu"`.
- Each item: `role="menuitem"` (or `role="menuitemcheckbox"` for Show Moves with `aria-checked`).
- Tab moves through items in DOM order (the focus trap from `useFocusTrap` already handles cycling).
- Arrow Up / Arrow Down also cycle (standard menu pattern). Implementation note: this is a small addition over Tab — bind `keydown` for `ArrowDown` / `ArrowUp` on the menu container and call `focus()` on the next/previous menuitem.
- Enter / Space invokes the focused item.
- Escape closes the menu.
- Focus traps inside the menu while open (use the existing `useFocusTrap(menuRef, open)` from Sprint 10).
- On close, focus returns to the trigger icon.

---

## E. Turn indicator

A new dedicated section at the top of the right column. It is the **first thing the eye lands on** when looking at the right column.

### E.1 Wording

| State                                                          | Text                         |
| -------------------------------------------------------------- | ---------------------------- |
| `isHumanTurn && !gameOver`                                     | **Your turn**                |
| `!isHumanTurn && !gameOver` (AI's turn, including AI thinking) | **Computer's turn**          |
| `gameOver`                                                     | **Game over**                |
| `state.lastTurnDanced === 'white' && humanSide === 'white'`    | **Your turn — danced**       |
| `state.lastTurnDanced === 'black' && humanSide === 'black'`    | **Your turn — danced**       |
| `state.lastTurnDanced && lastTurnDanced !== humanSide`         | **Computer's turn — danced** |

**Confirm wording: "Your turn" / "Computer's turn".** Keeping it second-person and describing the AI by what it is ("Computer") rather than naming it. The current code says "Turn: White" — that's an internal-data leak (which side is the human varies; `humanSide` is a setting). "Your turn" is unambiguous regardless of which colour the human plays.

### E.2 AI thinking sub-state

The current `Controls.tsx` separates "Computer's turn" (`!isHumanTurn`) from "AI thinking…" (`!isHumanTurn && !gameOver`, identical to the previous predicate in practice — the difference is `aiInFlightRef` in `GameProvider.tsx` for the _moment_ of computation).

**Recommendation: combine.** From the player's perspective the difference between "the AI just got its dice rolled" and "the AI is computing its move" and "the AI is animating its move" is invisible — all three are "Computer's turn, hands off". A separate "thinking" sub-text adds visual flicker (the text appears for ~150–300 ms during the AI's compute, then changes back).

If the implementing engineer prefers to keep an animation-tracker, the cleaner option is a small **animated indicator** below the main text — three pulsing dots — visible only while `aiInFlightRef.current` is true. (No CSS keyframe needed; reuse existing turn-glow primitive or render `…` with a CSS fade.) If in doubt, ship without the sub-indicator; the existing AI move-preview cue (ADR-0013) on the board itself is the canonical "AI is moving" feedback.

### E.3 Visual treatment

| Property          | Value                                                       |
| ----------------- | ----------------------------------------------------------- |
| Container height  | 64 px                                                       |
| Container padding | 12 px horizontal, centred vertically                        |
| Border-radius     | 8 px                                                        |
| Border            | `1px solid rgba(216, 197, 160, 0.22)` (matches side panels) |
| Font              | serif (`--gammon-font-serif`)                               |
| Font size         | 22 px (desktop), 20 px (iPad)                               |
| Font weight       | 600                                                         |
| Text colour       | `#f0e6d2` (page text)                                       |

**Background tint by active side.** A subtle wash, low opacity, that signals which side is active without competing with the board:

| State             | Background gradient                                                         | Token derivation                               |
| ----------------- | --------------------------------------------------------------------------- | ---------------------------------------------- |
| Your turn (human) | `linear-gradient(180deg, rgba(168, 216, 168, 0.12), rgba(40, 30, 18, 0.5))` | `accent.turnGlowHuman` (#a8d8a8) at 0.12 alpha |
| Computer's turn   | `linear-gradient(180deg, rgba(216, 168, 168, 0.12), rgba(40, 30, 18, 0.5))` | `accent.turnGlowAi` (#d8a8a8) at 0.12 alpha    |
| Game over         | `linear-gradient(180deg, rgba(244, 211, 94, 0.15), rgba(40, 30, 18, 0.5))`  | `accent.selection` (#f4d35e) at 0.15 alpha     |

These are existing palette tokens (`traditionalColors.accent.turnGlowHuman`, `.turnGlowAi`, `.selection`) — no new colours invented. The 0.12 alpha keeps the tint quiet enough to read as a subtle accent rather than a colour-coded panel.

**Contrast check.** Text colour `#f0e6d2` on the gradient mid-tone (`rgba(40, 30, 18, 0.5)` over the page background `#1f2c20`) yields a computed background near `#1a1810` and a contrast ratio > 12:1 — well above WCAG AAA 7:1.

### E.4 Danced notice

If `state.lastTurnDanced` is non-null on the current turn (i.e., the previous side just danced), append a small italicised line below the main label:

```
font-size: 13px;
font-style: italic;
color: #ffaa88;        /* existing .danced-notice color, ported from styles.css line 290 */
margin-top: 4px;
```

Wording: `White danced — turn forfeit` / `Black danced — turn forfeit` (existing wording from `Controls.tsx`).

The notice is also `aria-live="polite"` so a screen reader announces dances.

---

## F. Move log

### F.1 Behaviour

- **No longer collapsible from the UI.** The Settings toggle (`settings.moveLogVisible`) **stays in Settings** — power users who want it gone can hide it. Default is visible.
- Fixed-height scrolling region; fills the rest of the right column via `flex: 1` (already in the existing CSS, line 296 — preserved).
- Newest entry at the bottom (preserved per ADR-0009).
- **Auto-scroll to bottom on new entry.** Implementation: in `MoveLog.tsx`, add a `useEffect` keyed on `state.moveLog.length` that calls `listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' })`. Respect `prefers-reduced-motion` by using `behavior: 'auto'` when reduced motion is on (read via `matchMedia`).

### F.2 Why newest-at-bottom

ADR-0009 is the canonical answer; quoting in spirit: a paper score sheet reads top-to-bottom in temporal order. Reversing it (newest-at-top) would require the existing e2e tests (which assert ordering) to be re-written, and would invert how the player visually "writes" their game's history. Stick with newest-at-bottom.

### F.3 Content density

Recommended height: **`flex: 1` with a 200 px minimum** (rather than a hard cap). On a 720-px iPad inner-stage with the new turn indicator (64), scoreboard (52), pip count (36), hamburger row (44), gaps (~32 across), and the section paddings (~24), the move log lands at roughly 270 px on iPad and 350+ px on desktop. That's 20-25 entries visible at the 13 px font size — a typical backgammon game has 30-50 entries, so the player scrolls back to read older entries. This is the right ratio.

Don't impose a max height; on a tall display the log should grow.

### F.4 Empty state

Existing `move-log-empty` text ("No moves yet.") is preserved. Italic, low-contrast — already correct.

---

## G. Accessibility

### G.1 Tab order (focus progression)

Tab cycles through interactive elements in this order:

1. **Roll button** (when enabled).
2. **Done button** (when enabled).
3. **Hamburger icon**.
4. **Board hit-areas** — points 24 → 1, then bar, then off (per ADR-0012). Unchanged.
5. **Move log scrolling area** (a `tabindex="0"` wrapper so keyboard users can scroll with arrow keys). New — the existing `MoveLog.tsx` does not have this. The scrolling region itself becomes focusable so PageUp/PageDown / Home / End work.

Notes:

- The Scoreboard, Pip count, and Turn indicator are not focusable — they're informational text.
- The hamburger menu item that appears in the page focus order **does not include the closed menu's items** — those are inside an aria-hidden subtree until the menu is open.
- When the menu opens, focus moves into the menu (first menuitem). On close, focus returns to the icon. Implemented via `useFocusTrap`.

### G.2 ARIA labels

| Element                | ARIA                                                                                                                                                     |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Roll button            | text "Roll" suffices. `aria-disabled` mirrors disabled state.                                                                                            |
| Done button            | text "Done" suffices.                                                                                                                                    |
| Hamburger icon         | `aria-label="Open menu"` / `aria-label="Close menu"`. `aria-haspopup="menu"`. `aria-expanded` reflects state. `aria-controls="gammon-menu"`.             |
| Menu container         | `id="gammon-menu"`, `role="menu"`, `aria-label="Application menu"`.                                                                                      |
| Menu items             | `role="menuitem"`. Toggle items use `role="menuitemcheckbox"` with `aria-checked`.                                                                       |
| Menu group dividers    | wrapper `role="group"` with `aria-label="Turn"` / `"Game"` / `"More"`.                                                                                   |
| Turn indicator         | `aria-live="polite"` on a wrapping element so screen readers announce turn changes. The text content is the announcement (no extra `aria-label` needed). |
| Move log scroll region | `tabindex="0"`, existing `aria-label="Move log"`, `aria-live="polite"` (already present).                                                                |

### G.3 Touch-target audit

| Element                 | Width × Height           | Pass?                                                               |
| ----------------------- | ------------------------ | ------------------------------------------------------------------- |
| Roll                    | 120 × 56 (112 × 48 iPad) | yes (≥ 44)                                                          |
| Done                    | 120 × 56 (112 × 48 iPad) | yes                                                                 |
| Hamburger               | 44 × 44                  | yes (exact floor)                                                   |
| Menu items              | full width × 44          | yes                                                                 |
| Move log scroll wrapper | full width × ≥ 200       | not a tap target — focusable but not "actuated" in the touch sense. |

Inter-target spacing: Roll/Done are 16 px apart (12 px iPad). Hamburger sits in its own corner with > 60 px of clear space below until the turn indicator. Menu items have no inter-target gap — they're stacked, which is the standard menu pattern.

### G.4 Keyboard navigation — new wiring

- **Hamburger trigger**: button element; `Enter`/`Space` toggles via the native button behaviour. No new wiring beyond the click handler.
- **Menu items**: arrow-key navigation needs a `keydown` handler on the menu container that maps `ArrowDown` / `ArrowUp` to `focus()` calls on adjacent menuitems. `Home` / `End` jump to first / last item (standard menu pattern, low effort).
- **Move log scroll**: making the `<ol class="move-log-list">` (or an enclosing wrapper) `tabindex="0"` is one attribute. The browser handles arrow-key scrolling natively on a focusable scroll container.
- **Focus return on close**: `useFocusTrap` already returns focus to the previously-focused element on unmount. Verify this matches the existing modal behaviour.

### G.5 Reduced-motion

The new components introduce no new animations. The only motion the player sees is the existing checker slide / dice tumble / AI preview cue — all already gated by `prefers-reduced-motion` in `styles.css`. The auto-scroll on the move log should respect the same preference (use `behavior: 'auto'` when reduced-motion is on).

### G.6 Colour contrast spot-checks

| Pair                                                                                     | Ratio (approx) | WCAG                                                                 |
| ---------------------------------------------------------------------------------------- | -------------- | -------------------------------------------------------------------- |
| Turn indicator text `#f0e6d2` on tinted background (computed ~`#1a1810`)                 | ≥ 12:1         | AAA                                                                  |
| Roll/Done button text `#1a1208` on `linear-gradient(#d4af75, #a07a3e)` (existing tokens) | ~ 6.5:1        | AA Large (18 px ≥ "large" boundary) — sufficient for primary buttons |
| Move log entry text `#f0e6d2` on side-panel gradient                                     | ≥ 10:1         | AAA                                                                  |
| Group label `#b8a880` on menu surface `rgba(40,30,18,0.92)`                              | ~ 5.6:1        | AA                                                                   |

All pass AA at minimum. AAA is met for the body text; the gold buttons hit AA Large which is the appropriate target for chunky primary buttons.

---

## H. What's NOT changing

For clarity, the following are **out of scope** for this refactor:

1. **The SVG board.** `Board.tsx`, `Point.tsx`, `Bar.tsx`, `OffTray.tsx`, `Checker.tsx`, `DiceTray.tsx`, `BoardDefs.tsx`, `ShowMovesOverlay.tsx`, and `layout.ts` are not edited. The viewBox stays `0 0 900 600`, the geometry constants stay, the input pipeline stays.
2. **The rules engine, AI, dice, and state layers.** `src/rules/`, `src/ai/`, `src/dice/`, `src/state/` are not edited. The reducer's actions (`RollDice`, `EndTurn`, `UndoMove`, `ResetTurn`, `Resign`, `NewGame`, `NewMatch`, `SetAIDifficulty`, `SetMatchTarget`, `SetSetting`, `ResetStats`, `MoveChecker`, `SelectSource`, `ClearSelection`) are reused as-is. No new actions are required.
3. **The modals.** `SettingsPanel.tsx`, `RulesHelp.tsx`, `ResignDialog.tsx`, `GameOverPanel.tsx` keep their current visual design and modal pattern. The hamburger menu **opens** these modals; it does not replace them.
4. **The persistence schema.** No new state is being introduced; nothing changes in `src/state/persistence.ts` or `SCHEMA_VERSION`.
5. **Animation system.** Existing checker slide, dice tumble, turn-glow, AI preview cue are unchanged. The hamburger-menu open/close is a discrete show/hide — no animation is required, but a 100 ms fade-in via a single `@keyframes gammon-menu-fade` is fine and would not violate the "no animation library" invariant. Optional.
6. **Themes.** Only the traditional theme exists in Phase 1 and we use only its tokens. No new colours; no theme variations.
7. **The "Show Moves" overlay implementation.** The overlay is rendered by `ShowMovesOverlay.tsx`; the only change is **where** the toggle button lives (was in Controls; now in the hamburger menu). The toggle still flips the same App-local `showMoves` state.
8. **Settings modal contents.** The existing AI difficulty, Match length, Pip count visibility, Move log visibility, Sound, Theme, and Stats sections all stay. The "Stats" menu item just deep-links into this modal.
9. **The Settings difficulty / match-length selectors.** These move from being duplicated (Controls + Settings) to being **only in Settings**. The Settings code is untouched; the Controls code is what changes.
10. **The dice display fix** (PRD-side concern about colour-coding dice and hiding null slots). Separate work item, owned by the implementing engineer per the brief. **No layout interaction** with this refactor — the dice tray sits inside the SVG board, which we're not touching. The new primary-actions strip is _above_ the board; it doesn't crowd the dice.

---

## Implementation checklist (for the engineer)

A high-level work plan, in order. Not exhaustive — a working frontend engineer fills in the details.

1. **CSS:** add the new custom properties to `:root` in `styles.css`. Update `.gammon-stage-inner` grid to add a `primary-actions` row; bump the side column `min-width` from 220 → 260 (240 on iPad via media query).
2. **Layout:** add a `<div className="gammon-primary-actions">` between `.gammon-heading` and the board+side area in `App.tsx` (or change the grid template to include the new row). Render Roll and Done inside.
3. **New `<TurnIndicator />` component** in `src/ui/`. Reads `state` via `useGameState()`. Returns the text + tinted-background container.
4. **Refactor `Controls.tsx`:** strip out everything except logic computation. Remove difficulty/match-length selectors, side-to-move text, AI-thinking text, danced notice, Show Moves toggle, Resign, Settings, Help, New Game, Undo, Reset Turn buttons. What remains: nothing. The component is deleted, or repurposed as a render-nothing legacy export. The Roll and Done buttons are rendered by a new `<PrimaryActions />` component (or inline in `App.tsx` — engineer's call; my recommendation is a separate small component for testability).
5. **New `<HamburgerMenu />` component** in `src/ui/`. Owns its own open-state via `useState`. Receives the same callback props that `Controls.tsx` currently receives (`onOpenSettings`, `onOpenHelp`, `onResign`, `onToggleShowMoves`, `showMoves`) plus a new `onOpenStats` (which is `onOpenSettings` with a section hint). Dispatches `UndoMove`, `ResetTurn`, `NewMatch` directly using `useGameDispatch()`.
6. **New `useFocusTrap` integration** in `<HamburgerMenu />`. Reuses the existing hook from Sprint 10.
7. **`SettingsPanel.tsx`:** add an optional `defaultSection?: 'game' | 'display' | 'stats'` prop and a small `useEffect` that scrolls the section into view on mount when it's set. App.tsx tracks the requested section and resets it on close.
8. **`MoveLog.tsx`:** add `tabindex="0"` to the scrolling `<ol>`. Add a `useRef` + `useEffect` keyed on `state.moveLog.length` to scroll-to-bottom on append (respect `prefers-reduced-motion`).
9. **Remove the side-panel "Controls" surface** from the right column in `App.tsx`. The right column's bottom slot is now empty (the move log fills it via `flex: 1`).
10. **Tests:** the existing component tests for `Controls.tsx`, `MoveLog.tsx`, `Scoreboard.tsx`, `PipCount.tsx` will need updating (some assertions now point at `PrimaryActions` and `HamburgerMenu` instead). E2E tests that click `roll-button`, `done-button`, `undo-button`, etc. by `data-testid` should continue to work as long as the `data-testid` attributes are preserved on the corresponding buttons (Roll and Done in PrimaryActions; Undo, Reset, Show Moves, Resign, Settings, Help inside the menu — the menu must be opened first in those tests, an extra click).

---

## Open questions for the user

1. **"Stats" menu item — deep-link into Settings or its own simple modal?** The spec recommends deep-link (no new modal, honours the constraint). Confirm before the engineer implements; deep-linking requires a small `defaultSection` prop on `SettingsPanel`.
2. **AI thinking sub-indicator.** Spec recommends dropping the explicit "AI thinking…" text and relying on the existing on-board AI preview cue. Confirm — alternative is a three-dot pulse below "Computer's turn".
3. **"New Match" semantics in the menu.** The existing reducer has both `NewGame` (preserves match score if match is in progress) and `NewMatch` (resets match). The current main UI shows a "New Game" button. The spec replaces it with "New match" (the more user-friendly semantic — start a fresh match-to-N). If the user wants both, I'd recommend a single "New match" item with a confirmation if a match is in progress. Confirm.
4. **Group labels in the menu.** "TURN", "GAME", "MORE" header labels in the dropdown — keep them or remove for a cleaner look? Spec keeps them; trivial to remove.
5. **Hamburger anchor — top-right of right column vs. top-right of viewport.** Spec recommends top-right of right column (anchor matches affinity, keeps the page heading clean). The alternative (viewport top-right) is more conventional for full-width apps but feels detached in a fixed-aspect stage. Confirm.

End of spec.
