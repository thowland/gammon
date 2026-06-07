import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactElement,
} from 'react';
import { type PointIndex, type Position, isPointIndex, isPosition } from '../rules/board';
import { legalDestinationsFrom } from '../rules/moves';
import { canExtendTurn } from '../state/game';
import { GRADIENT_IDS } from '../themes';
import { cssVar } from '../themes/cssVars';
import { useGameDispatch, useGameState } from './GameProvider';
import { Bar } from './Bar';
import { BoardDefs } from './BoardDefs';
import { Checker } from './Checker';
import { CheckersLayer } from './CheckersLayer';
import { Cube } from './Cube';
import { type DiceAction, DiceClickArea, DiceTray } from './DiceTray';
import { OffTray } from './OffTray';
import { Point } from './Point';
import { ShowMovesOverlay } from './ShowMovesOverlay';
import { StackCountLabels } from './StackCountLabels';
import { type Slots, buildInitialSlots, updateSlots } from './checkerSlots';
import {
  BAR_WIDTH,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  CHECKER_RADIUS,
  FRAME_WIDTH,
  OFF_TRAY_WIDTH,
  POINT_HEIGHT,
  POINT_WIDTH,
  TOP_MARGIN,
  pointGeometry,
} from './layout';

/** Distance in CSS px the pointer must move before we consider it a drag. */
const DRAG_THRESHOLD = 6;

interface DragState {
  readonly source: Position;
  /** Pointer position in SVG-coordinate space (0,0 origin = SVG top-left). */
  readonly cursorX: number;
  readonly cursorY: number;
  /** Pointer position at drag start, used to apply DRAG_THRESHOLD. */
  readonly startX: number;
  readonly startY: number;
  readonly active: boolean;
  /** The position the pointer is currently over, or null if off-board. */
  readonly hoverPosition: Position | null;
}

export interface BoardProps {
  /**
   * Sprint 8: when true, the Show Moves overlay is rendered above
   * the board. Toggled by the parent (typically a state flag in
   * `App.tsx`) so the parent can also flip it off automatically
   * when a move commits.
   */
  readonly showMoves?: boolean;
}

/**
 * The single SVG board. All pointer interaction routes through here.
 *
 * Click-and-click vs. drag-and-drop share one state machine:
 *
 *   pointerdown on a position with our checker:
 *     - record source, start tracking pointer for possible drag
 *     - dispatch SelectSource(source) immediately so click-and-click
 *       feedback (highlight) appears straight away
 *
 *   pointermove (while pointer is held):
 *     - if the cursor has moved more than DRAG_THRESHOLD pixels,
 *       enter "active drag" mode and begin drawing the ghost checker
 *
 *   pointerup:
 *     - if active drag: commit move source -> hit-test target. If no
 *       valid target, cancel selection.
 *     - if not active drag (still under threshold): the original
 *       SelectSource stands; the next pointerup on a different position
 *       commits the move (classic click-and-click).
 *
 *   tap-source-twice cancels (handled by reducer's SelectSource action).
 *
 * **Pointer events only.** No `dragstart`/`dragover`/`drop` — those are
 * broken on iOS Safari per CLAUDE.md invariant 4.
 *
 * **Keyboard navigation (Sprint 10).** Implemented as a *separate* input
 * modality (CLAUDE.md invariant 4 keeps pointer and keyboard plumbing
 * apart). Each interactive position (24 points + bar + off) is a
 * focusable rectangular hit area with `tabIndex={0}` and an explicit
 * `aria-label` describing the point and its contents. The Tab/Shift-Tab
 * order is descending point numbers (24 → 1), then bar, then off-tray
 * — the natural reading order for a player surveying the board from
 * their starting points outward — followed by the action buttons in
 * the side panel (`Controls.tsx`). See ADR-0012.
 *
 * Key bindings:
 *   - Enter / Space — select the focused position (same as a tap).
 *   - Escape — cancel the current selection.
 *   - Arrow Left / Right — move focus between positions within a row.
 *   - Arrow Up / Down — move focus between top and bottom rows
 *     (mirroring across the board's vertical centre).
 */
export function Board({ showMoves = false }: BoardProps = {}): ReactElement {
  const state = useGameState();
  const dispatch = useGameDispatch();
  const svgRef = useRef<SVGSVGElement>(null);
  // Drag state is mirrored into a ref so that handlers reading it
  // (pointermove updates pointermove, pointermove updates need to be
  // visible to pointerup) see the latest value within a single gesture
  // — closures captured at the start of the gesture would see stale
  // state otherwise.
  const dragRef = useRef<DragState | null>(null);
  const [drag, setDragState] = useState<DragState | null>(null);
  const setDrag = useCallback((next: DragState | null): void => {
    dragRef.current = next;
    setDragState(next);
  }, []);
  // Mirror state.selection into a ref for the same reason — a synchronous
  // sequence of pointerdown/up within one gesture must observe the
  // selection that the immediately-prior dispatch produced, even though
  // React hasn't re-rendered yet.
  const selectionRef = useRef(state.selection);
  selectionRef.current = state.selection;

  const positionFromNode = useCallback((start: Element | null): Position | null => {
    let node: Element | null = start;
    while (node && node !== svgRef.current) {
      const attr = node.getAttribute('data-position');
      if (attr !== null) {
        if (attr === 'bar' || attr === 'off') return attr;
        const num = Number(attr);
        return isPointIndex(num) ? (num as PointIndex) : null;
      }
      node = node.parentElement;
    }
    return null;
  }, []);

  const positionFromEvent = useCallback(
    (e: PointerEvent<SVGSVGElement>): Position | null => {
      // 2026-05-11 fix: while a drag is in progress we call
      // setPointerCapture on the source element, which locks `e.target`
      // to the source for every subsequent pointermove / pointerup.
      // That made positionFromEvent always return the source on drop,
      // so drag-and-drop pickup worked but the drop became a no-op
      // (handlePointerUp saw target === source and dispatched
      // ClearSelection). Use elementFromPoint(clientX, clientY) to
      // find what the pointer is *actually* over — that works in both
      // captured (drag) and non-captured (click) cases, and equals
      // `e.target` in the click case.
      //
      // jsdom (used by component tests) doesn't implement
      // elementFromPoint; guard and fall back to e.target there. In
      // practice the test pipeline doesn't exercise pointer capture,
      // so the fallback path is correct for those.
      if (typeof document.elementFromPoint === 'function') {
        const at = document.elementFromPoint(e.clientX, e.clientY) as Element | null;
        const viaPoint = positionFromNode(at);
        if (viaPoint !== null) return viaPoint;
      }
      return positionFromNode(e.target as Element);
    },
    [positionFromNode]
  );

  const cursorInSvg = useCallback((e: PointerEvent<SVGSVGElement>): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg || typeof svg.createSVGPoint !== 'function') {
      // jsdom (test) and other environments without full SVG support.
      // The drag-ghost coordinates only matter visually; raw client
      // coords are good enough for tests, where the drag never paints.
      return { x: e.clientX, y: e.clientY };
    }
    // SVG coordinate transform: getCTM() inverse mapped via DOMPoint.
    try {
      const point = svg.createSVGPoint();
      point.x = e.clientX;
      point.y = e.clientY;
      const ctm = svg.getScreenCTM();
      if (!ctm) return { x: e.clientX, y: e.clientY };
      const transformed = point.matrixTransform(ctm.inverse());
      return { x: transformed.x, y: transformed.y };
    } catch {
      return { x: e.clientX, y: e.clientY };
    }
  }, []);

  const handlePointerDown = useCallback(
    (e: PointerEvent<SVGSVGElement>): void => {
      // Ignore non-primary mouse buttons. Touch always reports button 0.
      // jsdom doesn't always populate `button`, so treat undefined as 0.
      if (e.button !== undefined && e.button !== 0) return;
      // Sprint 6: ignore all pointer input when it's the AI's turn.
      // The AI dispatches its own MoveChecker actions via the
      // GameProvider hook; the human cannot act on its behalf.
      if (state.sideToMove !== state.humanSide) return;
      const pos = positionFromEvent(e);
      if (pos === null || !isPosition(pos)) return;
      const cursor = cursorInSvg(e);
      // ADR-0026: speed-play tap mode. Skip the click-and-click select
      // step; the tap-commit happens at pointerup so drag still works.
      const speedPlayActive = state.settings.speedPlayEnabled && state.dice !== null;
      const currentSelection = selectionRef.current;
      // Non-speed-play: if we already had a selection and tap a
      // different position, treat this pointerdown as the click-and-
      // click commit. (Skipped in speed-play — every tap is fresh.)
      if (!speedPlayActive && currentSelection !== null && currentSelection !== pos) {
        dispatch({ type: 'MoveChecker', from: currentSelection, to: pos });
        setDrag(null);
        return;
      }
      if (!speedPlayActive) {
        dispatch({ type: 'SelectSource', position: pos });
      }
      try {
        (e.target as Element).setPointerCapture?.(e.pointerId);
      } catch {
        // ignore — capture isn't critical
      }
      setDrag({
        source: pos,
        cursorX: cursor.x,
        cursorY: cursor.y,
        startX: cursor.x,
        startY: cursor.y,
        active: false,
        hoverPosition: pos,
      });
    },
    [
      cursorInSvg,
      dispatch,
      positionFromEvent,
      setDrag,
      state.dice,
      state.humanSide,
      state.settings.speedPlayEnabled,
      state.sideToMove,
    ]
  );

  const handlePointerMove = useCallback(
    (e: PointerEvent<SVGSVGElement>): void => {
      const current = dragRef.current;
      if (!current) return;
      const cursor = cursorInSvg(e);
      // If clientX/Y are NaN (some test environments don't propagate
      // them through synthesised events), accept the move as exceeding
      // the drag threshold so drag-vs-click can still be exercised.
      const dx = cursor.x - current.startX;
      const dy = cursor.y - current.startY;
      const moved = Math.hypot(dx, dy);
      const active = current.active || moved > DRAG_THRESHOLD || Number.isNaN(moved);
      const hover = positionFromEvent(e);
      setDrag({
        ...current,
        cursorX: cursor.x,
        cursorY: cursor.y,
        active,
        hoverPosition: hover,
      });
    },
    [cursorInSvg, positionFromEvent, setDrag]
  );

  const handlePointerUp = useCallback(
    (e: PointerEvent<SVGSVGElement>): void => {
      const current = dragRef.current;
      if (!current) return;
      // Active drag -> commit on release target (works in both
      // speed-play and classic modes).
      if (current.active) {
        const target = positionFromEvent(e);
        if (target !== null && target !== current.source) {
          dispatch({ type: 'MoveChecker', from: current.source, to: target });
        } else {
          dispatch({ type: 'ClearSelection' });
        }
        setDrag(null);
        return;
      }
      // Non-drag tap.
      // ADR-0026: in speed-play mode, commit a single-die move using
      // the left die (fallback to right) via the reducer.
      if (state.settings.speedPlayEnabled && state.dice !== null) {
        dispatch({ type: 'SpeedPlayTap', position: current.source });
      }
      // Non-speed-play non-drag: leave the SelectSource result intact
      // so the next click can act as the destination (classic click-
      // and-click flow).
      setDrag(null);
    },
    [dispatch, positionFromEvent, setDrag, state.dice, state.settings.speedPlayEnabled]
  );

  const handlePointerCancel = useCallback((): void => {
    setDrag(null);
  }, [setDrag]);

  // Compute side currently held by drag-ghost, if any.
  const ghostSide = drag?.active && state.sideToMove ? state.sideToMove : null;

  // What action — if any — the dice tray click should trigger. Two
  // contexts share the same hit rect:
  //   - 'end-turn': human has consumed every legal play; same gate as
  //     the Done button. Clicking commits the turn.
  //   - 'roll':     the opponent just played; the human hasn't rolled
  //     yet. The stale opponent dice are visible (state.previousDice);
  //     clicking them rolls a fresh pair, same as the Roll button.
  // Both DiceTray (visual ring) and the separate DiceClickArea (hit
  // rect rendered after the per-position hits) share this value.
  const isHumanTurn = state.sideToMove === state.humanSide;
  const gameOver = state.gameResult !== null;
  const diceRolled = state.dice !== null;
  let diceAction: DiceAction | null = null;
  if (isHumanTurn && !gameOver) {
    if (diceRolled && !canExtendTurn(state)) {
      diceAction = 'end-turn';
    } else if (!diceRolled && state.previousDice !== null) {
      diceAction = 'roll';
    } else if (
      // ADR-0026: speed-play flip — only when no other dice action
      // applies, the player has two distinct dice remaining, and
      // speed-play is on.
      diceRolled &&
      state.settings.speedPlayEnabled &&
      state.diceRemaining.length >= 2 &&
      state.diceRemaining[0] !== state.diceRemaining[1]
    ) {
      diceAction = 'flip';
    }
  }

  // Compute the set of legal destination positions for the current
  // selection. Recomputed cheaply on each render — the rules engine is
  // pure and small. Sprint 3 highlights only point destinations; bar
  // and off targets are reachable from the rules engine but the UI
  // needs no drag-ghost feedback for them yet.
  const legalTargets = useMemo<Set<Position>>(() => {
    if (state.selection === null) return new Set();
    const dests = legalDestinationsFrom(
      state.board,
      state.sideToMove,
      state.diceRemaining,
      state.selection
    );
    return new Set<Position>(dests.map((m) => m.to));
  }, [state.board, state.diceRemaining, state.selection, state.sideToMove]);

  // True iff the pointer is currently over a legal destination during
  // an active drag. Surfaces as `data-drag-over-legal` on the SVG root
  // so tests can assert visual-feedback wiring without snapshotting
  // colours.
  const dragOverLegal = !!(
    drag?.active &&
    drag.hoverPosition !== null &&
    legalTargets.has(drag.hoverPosition)
  );

  // ------------------------------------------------------------------
  // Turn-handoff glow — Sprint 9.
  //
  // When sideToMove flips, briefly flash a glow on the side that just
  // gained control. We track the previous side in a ref and toggle a
  // `glowing` flag for the animation duration. The flag drives a
  // `data-glow-side` attribute on the SVG root that the glow ring
  // (drawn near the bar) reads.
  // ------------------------------------------------------------------
  const prevSideRef = useRef<typeof state.sideToMove | null>(null);
  const [glowSide, setGlowSide] = useState<typeof state.sideToMove | null>(null);
  useEffect(() => {
    if (prevSideRef.current !== null && prevSideRef.current !== state.sideToMove) {
      setGlowSide(state.sideToMove);
      const t = setTimeout(() => setGlowSide(null), 500);
      prevSideRef.current = state.sideToMove;
      return () => clearTimeout(t);
    }
    prevSideRef.current = state.sideToMove;
  }, [state.sideToMove]);

  // ------------------------------------------------------------------
  // Slot-tracking for the flat CheckersLayer (ADR-0015).
  //
  // Each physical checker disc has a stable per-side identity — slots
  // labelled `white-0..white-14` and `black-0..black-14`. The mapping
  // from slot id to current position is computed by diffing the
  // previous and current `state.board` between renders. The diff is
  // cheap and produces exactly one (loser, gainer) pair per side per
  // dispatched MoveChecker — which is precisely what we need to drive
  // the CSS `transition: transform` rule on `.gammon-checker`: the
  // moved slot's <g> stays mounted, its `transform` attribute updates,
  // and the browser interpolates between the source and destination
  // coordinates.
  //
  // Initial render (and any "reset to fresh state" — NewGame /
  // NewMatch / state hydration from localStorage) re-derives the
  // slots from scratch so we don't try to "animate from current to
  // starting." Persisted state is loaded into the reducer at provider
  // construction time, so `useMemo` with no dependencies on first
  // render gives the right initial mapping (the first board that the
  // Board sees is the loaded board, not the default starting board).
  // ------------------------------------------------------------------
  const slotsRef = useRef<Slots | null>(null);
  if (slotsRef.current === null) {
    slotsRef.current = buildInitialSlots(state.board);
  }
  const prevBoardRef = useRef(state.board);
  if (prevBoardRef.current !== state.board) {
    slotsRef.current = updateSlots(slotsRef.current, state.board);
    prevBoardRef.current = state.board;
  }
  const slots = slotsRef.current;

  // ------------------------------------------------------------------
  // Keyboard navigation — Sprint 10.
  //
  // Each interactive position in the SVG hosts a focusable
  // `<rect tabIndex={0}>` (see PointHitArea below, plus the bar and
  // off-tray hit areas declared inline). Key handling delegates here
  // via the rect's onKeyDown.
  // ------------------------------------------------------------------
  const focusPosition = useCallback((pos: Position): void => {
    const svg = svgRef.current;
    if (!svg) return;
    // Each focusable hit area carries `data-focus-position={pos}`.
    const target = svg.querySelector<SVGElement>(`[data-focus-position="${String(pos)}"]`);
    if (target && typeof target.focus === 'function') {
      target.focus();
    }
  }, []);

  const handlePositionKeyDown = useCallback(
    (e: KeyboardEvent<SVGElement>, pos: Position): void => {
      if (state.sideToMove !== state.humanSide || state.gameResult !== null) return;
      switch (e.key) {
        case 'Enter':
        case ' ': {
          e.preventDefault();
          const currentSelection = selectionRef.current;
          const speedPlayActive = state.settings.speedPlayEnabled && state.dice !== null;
          if (!speedPlayActive && currentSelection !== null && currentSelection !== pos) {
            dispatch({ type: 'MoveChecker', from: currentSelection, to: pos });
          } else if (speedPlayActive) {
            // ADR-0026: speed-play tap from keyboard.
            dispatch({ type: 'SpeedPlayTap', position: pos });
          } else {
            dispatch({ type: 'SelectSource', position: pos });
          }
          return;
        }
        case 'Escape': {
          e.preventDefault();
          dispatch({ type: 'ClearSelection' });
          return;
        }
        case 'ArrowLeft':
        case 'ArrowRight':
        case 'ArrowUp':
        case 'ArrowDown': {
          e.preventDefault();
          const next = neighborPosition(pos, e.key);
          if (next !== null) focusPosition(next);
          return;
        }
        default:
          return;
      }
    },
    [
      dispatch,
      focusPosition,
      state.dice,
      state.gameResult,
      state.humanSide,
      state.settings.speedPlayEnabled,
      state.sideToMove,
    ]
  );

  return (
    <svg
      ref={svgRef}
      role="img"
      aria-label="Backgammon board"
      viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`}
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid meet"
      className="gammon-board-svg"
      data-testid="board-svg"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      data-drag-over-legal={dragOverLegal ? 'true' : 'false'}
      data-theme="traditional"
      data-glow-side={glowSide ?? ''}
    >
      <BoardDefs />

      {/* Wood-grain frame — fills the entire viewBox. */}
      <rect
        width={BOARD_WIDTH}
        height={BOARD_HEIGHT}
        fill={`url(#${GRADIENT_IDS.frame})`}
        data-testid="board-frame"
      />

      {/* Top and bottom rails — the dark strips that visually delimit
          the wooden border above/below the playing field. They sit
          outside the points so the frame reads as a "rail" rather than
          a flat colour. */}
      <rect
        x={FRAME_WIDTH}
        y={FRAME_WIDTH}
        width={BOARD_WIDTH - FRAME_WIDTH * 2}
        height={TOP_MARGIN - FRAME_WIDTH}
        fill={`url(#${GRADIENT_IDS.frame})`}
        opacity={0.6}
      />
      <rect
        x={FRAME_WIDTH}
        y={BOARD_HEIGHT - TOP_MARGIN}
        width={BOARD_WIDTH - FRAME_WIDTH * 2}
        height={TOP_MARGIN - FRAME_WIDTH}
        fill={`url(#${GRADIENT_IDS.frame})`}
        opacity={0.6}
      />

      {/* Inner playing surfaces — left half (points 7..18) and right
          half (points 1..6, 19..24). The split mirrors the bar's
          position so the surface gradient lines up cleanly. */}
      <rect
        x={OFF_TRAY_WIDTH}
        y={TOP_MARGIN}
        width={6 * POINT_WIDTH}
        height={BOARD_HEIGHT - TOP_MARGIN * 2}
        fill={`url(#${GRADIENT_IDS.surfaceLeft})`}
        data-testid="surface-left"
      />
      <rect
        x={OFF_TRAY_WIDTH + 6 * POINT_WIDTH + BAR_WIDTH}
        y={TOP_MARGIN}
        width={6 * POINT_WIDTH}
        height={BOARD_HEIGHT - TOP_MARGIN * 2}
        fill={`url(#${GRADIENT_IDS.surfaceRight})`}
        data-testid="surface-right"
      />

      <OffTray off={state.board.off} selected={state.selection === 'off'} />

      {Array.from({ length: 24 }, (_, i) => {
        const idx = (i + 1) as PointIndex;
        const point = state.board.points[idx];
        if (!point) return null;
        return (
          <Point
            key={idx}
            index={idx}
            state={point}
            selected={state.selection === idx}
            legalTarget={legalTargets.has(idx)}
          />
        );
      })}

      <Bar bar={state.board.bar} selected={state.selection === 'bar'} />

      {/*
        Flat checker overlay — ADR-0015. Every disc on the board lives
        here as a child of one stable group. Each disc's `<g>` carries
        a `transform="translate(x, y)"` whose target updates when the
        slot's position changes; the CSS `transition: transform` rule
        on `.gammon-checker` interpolates that move into a slide.
        Painted AFTER triangles / bar / off-tray so the discs sit on
        top of the inlay; painted BEFORE the legal-target overlay
        below so a tall stack still doesn't occlude the ring.
      */}
      <CheckersLayer slots={slots} />

      {/* Stack count labels for stacks > 5. Painted after the checker
          layer so the count reads on top of the visible 5-th disc,
          mirroring the pre-refactor look. */}
      <StackCountLabels board={state.board} />

      {(() => {
        // 2026-05-11 polish: keep the opponent's roll visible until the
        // player rolls again. The dice's click hit-rect is rendered
        // separately by DiceClickArea further down so it sits above
        // the per-position hit areas (the bar in particular covers
        // the centre of the board).
        const previousSide: 'white' | 'black' = state.sideToMove === 'white' ? 'black' : 'white';
        return (
          <DiceTray
            dice={state.dice}
            side={state.sideToMove}
            previousDice={state.previousDice}
            previousSide={previousSide}
            action={diceAction}
            nextDice={
              isHumanTurn && state.settings.speedPlayEnabled && diceRolled
                ? state.diceRemaining
                : null
            }
            highlightNext={
              isHumanTurn &&
              state.settings.speedPlayEnabled &&
              diceRolled &&
              state.diceRemaining.length > 0
            }
          />
        );
      })()}

      {/*
        Legal-target overlay — Sprint 11 fit-and-finish (ADR-0014).

        Tall stacks of checkers (e.g. point 6 with 5) are rendered
        AFTER the per-`Point` legal-target ring, so the ring was
        getting visually occluded. We render an overlay layer here in
        document order — after Bar / DiceTray and after the
        per-`Point` rings — so the indicator sits on top of any stack.

        `pointer-events="none"` keeps clicks falling through to the
        underlying point hit-area. The overlay carries the same
        `data-testid="legal-target-{n}"` selector used by tests so
        existing assertions still find a ring per legal target.
      */}
      {state.selection !== null && legalTargets.size > 0 ? (
        <g data-testid="legal-targets-overlay" pointerEvents="none">
          {Array.from(legalTargets).map((pos) =>
            typeof pos === 'number' ? (
              <LegalTargetRing key={`lt-${pos}`} index={pos as PointIndex} />
            ) : null
          )}
        </g>
      ) : null}

      {/* Turn-handoff glow ring — Sprint 9.
          A soft rectangular outline drawn around the half belonging to
          the side that just got the turn. Animation is the
          `gammon-turn-glow` keyframe defined in styles.css; the
          `gammon-turn-glow` class is applied via `data-glow-side`. */}
      {glowSide ? (
        <rect
          className="gammon-turn-glow"
          data-testid="turn-glow"
          data-glow-side={glowSide}
          x={glowSide === 'white' ? OFF_TRAY_WIDTH + 6 * POINT_WIDTH + BAR_WIDTH : OFF_TRAY_WIDTH}
          y={TOP_MARGIN}
          width={6 * POINT_WIDTH}
          height={BOARD_HEIGHT - TOP_MARGIN * 2}
          fill="none"
          stroke={
            glowSide === 'white'
              ? 'var(--gammon-accent-turn-glow-human)'
              : 'var(--gammon-accent-turn-glow-ai)'
          }
          strokeWidth={2}
          opacity={0.85}
          pointerEvents="none"
          style={
            {
              '--gammon-glow-color':
                glowSide === 'white'
                  ? 'var(--gammon-accent-turn-glow-human)'
                  : 'var(--gammon-accent-turn-glow-ai)',
            } as CSSProperties
          }
        />
      ) : null}

      {/* Show Moves overlay — Sprint 8. Rendered between dice and
          drag ghost so an active drag still appears on top. */}
      {showMoves ? <ShowMovesOverlay /> : null}

      {/* Drag ghost — drawn last so it floats above everything else. */}
      {drag?.active && ghostSide ? (
        <Checker cx={drag.cursorX} cy={drag.cursorY} side={ghostSide} ghost />
      ) : null}

      {/*
        Generous square hit areas overlaying narrow point triangles so
        touch-sized fingers can land moves. Drawn last (above triangles
        but pointer-events-only — no fill so they don't visually
        obscure). Each hit area is also the keyboard-focusable element
        (Sprint 10) carrying `tabIndex`, `role="button"`, an explicit
        `aria-label`, and an `onKeyDown` handler delegating to the
        Board.

        Tab order: descending point numbers (24 → 1) — see ADR-0012.
        We render in reverse to keep the natural DOM-order Tab sequence.
      */}
      {Array.from({ length: 24 }, (_, i) => {
        const idx = (24 - i) as PointIndex;
        const point = state.board.points[idx]!;
        return (
          <PointHitArea
            key={`hit-${idx}`}
            index={idx}
            legalTarget={legalTargets.has(idx)}
            point={point}
            selected={state.selection === idx}
            onKeyDown={handlePositionKeyDown}
          />
        );
      })}

      {/* Bar focusable hit area — comes after the points in tab order. */}
      <BarHitArea
        bar={state.board.bar}
        selected={state.selection === 'bar'}
        legalTarget={legalTargets.has('bar')}
        onKeyDown={handlePositionKeyDown}
      />

      {/* Off-tray focusable hit area — comes after the bar. */}
      <OffHitArea
        off={state.board.off}
        humanSide={state.humanSide}
        selected={state.selection === 'off'}
        legalTarget={legalTargets.has('off')}
        onKeyDown={handlePositionKeyDown}
      />

      {/* Dice click hit area — drawn AFTER all the per-position hit
          areas so it sits on top of them. Without this layering the
          bar hit area (which spans the entire centre column) catches
          the click first and the dice never fire. Dispatches either
          EndTurn or RollDice depending on `diceAction`. 2026-05-11. */}
      {diceAction !== null ? (
        <DiceClickArea
          action={diceAction}
          onClick={() => {
            if (diceAction === 'end-turn') dispatch({ type: 'EndTurn' });
            else if (diceAction === 'flip') dispatch({ type: 'FlipDice' });
            else dispatch({ type: 'RollDice' });
          }}
        />
      ) : null}

      {/* Doubling cube — painted LAST so it sits above the bar hit
          area (which would otherwise intercept clicks meant for the
          cube). The Cube component disables its own pointer events
          when not offerable, so the bar hit area still receives
          clicks in the cube's small footprint at other times. */}
      {state.settings.cubeEnabled ? (
        <Cube
          value={state.match.cubeValue}
          owner={state.match.cubeOwner}
          pending={state.match.pendingOffer !== null}
        />
      ) : null}

      {/* Visible CHECKER_RADIUS reference for layout asserts in tests */}
      <desc>checker-radius:{CHECKER_RADIUS}</desc>
    </svg>
  );
}

interface PointHitAreaProps {
  readonly index: PointIndex;
  readonly legalTarget: boolean;
  readonly point: { count: number; side: 'white' | 'black' | null };
  readonly selected: boolean;
  readonly onKeyDown: (e: KeyboardEvent<SVGElement>, index: PointIndex) => void;
}

/**
 * Invisible rectangular hit area covering the full column for a point,
 * so dropping a checker anywhere over the column counts. The triangle
 * itself is what gets visually highlighted; this rect handles touch
 * forgiveness.
 *
 * Sprint 3 surfaces the legal-target state via `data-legal-target`
 * for tests; the visual highlight lives on the underlying `Point`.
 *
 * Sprint 10: also serves as the keyboard-focusable element for the
 * point. `tabIndex={0}`, `role="button"`, an `aria-label` describing
 * the point's contents, and a delegated `onKeyDown`. The rect is the
 * full POINT_WIDTH × POINT_HEIGHT box (≥ 60×280 px in viewBox units)
 * — comfortably exceeds the 44 px touch-target minimum.
 */
function PointHitArea({
  index,
  legalTarget,
  point,
  selected,
  onKeyDown,
}: PointHitAreaProps): ReactElement {
  const isTop = index >= 13;
  const col =
    index >= 1 && index <= 6
      ? 11 - (index - 1)
      : index >= 7 && index <= 12
        ? 11 - (index - 1)
        : index - 13;
  const x = OFF_TRAY_WIDTH + col * POINT_WIDTH + (col >= 6 ? BAR_WIDTH : 0);
  const y = isTop ? TOP_MARGIN : BOARD_HEIGHT - TOP_MARGIN - POINT_HEIGHT;
  return (
    <rect
      x={x}
      y={y}
      width={POINT_WIDTH}
      height={POINT_HEIGHT}
      fill="transparent"
      data-position={index}
      data-focus-position={index}
      data-testid={`hit-${index}`}
      data-legal-target={legalTarget ? 'true' : 'false'}
      pointerEvents="all"
      tabIndex={0}
      role="button"
      aria-label={pointAriaLabel(index, point, selected, legalTarget)}
      aria-pressed={selected}
      onKeyDown={(e) => onKeyDown(e, index)}
      className="gammon-point-hit"
    />
  );
}

interface BarHitAreaProps {
  readonly bar: { white: number; black: number };
  readonly selected: boolean;
  readonly legalTarget: boolean;
  readonly onKeyDown: (e: KeyboardEvent<SVGElement>, pos: Position) => void;
}

/**
 * Invisible focusable hit-area rectangle for the bar. The `Bar`
 * component already renders the visible bar surface and stacked
 * checkers; this rect on top is what receives keyboard focus and
 * pointer events for tab-order purposes.
 */
function BarHitArea({ bar, selected, legalTarget, onKeyDown }: BarHitAreaProps): ReactElement {
  const x = OFF_TRAY_WIDTH + 6 * POINT_WIDTH;
  const y = TOP_MARGIN;
  const width = BAR_WIDTH;
  const height = BOARD_HEIGHT - TOP_MARGIN * 2;
  return (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      fill="transparent"
      data-position="bar"
      data-focus-position="bar"
      data-testid="hit-bar"
      data-legal-target={legalTarget ? 'true' : 'false'}
      pointerEvents="all"
      tabIndex={0}
      role="button"
      aria-label={`Bar: ${bar.white} white, ${bar.black} black${selected ? ' (selected)' : ''}`}
      aria-pressed={selected}
      onKeyDown={(e) => onKeyDown(e, 'bar')}
      className="gammon-point-hit"
    />
  );
}

interface OffHitAreaProps {
  readonly off: { white: number; black: number };
  readonly humanSide: 'white' | 'black';
  readonly selected: boolean;
  readonly legalTarget: boolean;
  readonly onKeyDown: (e: KeyboardEvent<SVGElement>, pos: Position) => void;
}

/**
 * Focusable hit-area rectangle for the human's off-tray. We focus the
 * human's off-tray (the AI's tray is irrelevant from a keyboard-input
 * perspective — the human can never bear off into the AI's tray).
 */
function OffHitArea({
  off,
  humanSide,
  selected,
  legalTarget,
  onKeyDown,
}: OffHitAreaProps): ReactElement {
  // White's tray is on the right of the playing field; black's on the
  // left. The hit area covers the human's tray — the same one the
  // pointer-event router already targets via `data-position="off"`.
  const x = humanSide === 'white' ? BOARD_WIDTH - OFF_TRAY_WIDTH : 0;
  const y = TOP_MARGIN;
  const width = OFF_TRAY_WIDTH;
  const height = BOARD_HEIGHT - TOP_MARGIN * 2;
  const myOff = off[humanSide];
  return (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      fill="transparent"
      data-position="off"
      data-focus-position="off"
      data-testid="hit-off"
      data-legal-target={legalTarget ? 'true' : 'false'}
      pointerEvents="all"
      tabIndex={0}
      role="button"
      aria-label={`Bear-off tray: ${myOff} of 15 borne off${selected ? ' (selected)' : ''}`}
      aria-pressed={selected}
      onKeyDown={(e) => onKeyDown(e, 'off')}
      className="gammon-point-hit"
    />
  );
}

/**
 * Top-level legal-target ring overlay (ADR-0014).
 *
 * Drawn in document order AFTER all checker stacks so the ring is
 * never occluded by a tall stack (e.g. point 6 with 5 checkers).
 * Geometry mirrors the original `Point.tsx` ring exactly so the
 * pixel position is unchanged from before — only the layering moved.
 *
 * The wrapping `<g data-testid="legal-targets-overlay">` carries
 * `pointer-events="none"` so clicks fall through to the underlying
 * point hit-area.
 */
function LegalTargetRing({ index }: { readonly index: PointIndex }): ReactElement {
  const geom = pointGeometry(index);
  return (
    <circle
      cx={geom.centerX}
      cy={(geom.baseY + geom.tipY) / 2}
      r={CHECKER_RADIUS / 2}
      fill={cssVar('accentLegalTarget')}
      opacity={0.55}
      pointerEvents="none"
      data-testid={`legal-target-${index}`}
      data-legal-target-overlay="true"
    />
  );
}

function pointAriaLabel(
  index: PointIndex,
  point: { count: number; side: 'white' | 'black' | null },
  selected: boolean,
  legalTarget: boolean
): string {
  const occupancy =
    point.count === 0
      ? 'empty'
      : `${point.count} ${point.side} checker${point.count === 1 ? '' : 's'}`;
  const tags: string[] = [];
  if (selected) tags.push('selected');
  if (legalTarget) tags.push('legal target');
  const tail = tags.length > 0 ? ` (${tags.join(', ')})` : '';
  return `Point ${index}: ${occupancy}${tail}`;
}

/**
 * Compute the next position to focus given an arrow key press. The
 * 24 points are arranged in two rows of 12 — top row 13..24 left-to-
 * right and bottom row 12..1 also left-to-right (i.e., bottom row
 * descends as you read left-to-right because point 1 sits at the
 * bottom-right). Bar sits in the middle vertically; off-tray sits
 * outside the right edge for white (or left edge for black).
 *
 * Behaviour:
 *   - ArrowLeft / ArrowRight — move along the row.
 *   - ArrowUp / ArrowDown — flip across the centre to the mirror
 *     point in the opposite row.
 *   - From the bar — Up enters the top row at point 18, Down enters
 *     the bottom row at point 7 (the mid-row positions adjacent to
 *     the bar). Left/right step into the nearest point on either
 *     side of the bar.
 *
 * Off-tray and bar edge cases stop at themselves rather than wrap.
 */
function neighborPosition(pos: Position, key: string): Position | null {
  if (pos === 'off') {
    // From the off tray, pressing left moves to point 1 (or 24 for
    // black; we mirror by treating the same direction concept as
    // "go inward from the human side"). We don't have humanSide here
    // — keep behaviour symmetric and just return null on left/right.
    if (key === 'ArrowUp' || key === 'ArrowDown') return 'bar';
    return null;
  }
  if (pos === 'bar') {
    if (key === 'ArrowUp') return 18 as PointIndex;
    if (key === 'ArrowDown') return 7 as PointIndex;
    if (key === 'ArrowLeft') return 12 as PointIndex; // bottom-row left-of-bar
    if (key === 'ArrowRight') return 6 as PointIndex; // bottom-row right-of-bar
    return null;
  }
  // pos is a PointIndex 1..24. Map to (row, col).
  const isTopRow = pos >= 13;
  // Column 0..11 left-to-right within the row.
  let col: number;
  if (pos >= 1 && pos <= 6)
    col = 11 - (pos - 1); // n=1 -> col 11
  else if (pos >= 7 && pos <= 12)
    col = 11 - (pos - 1); // n=12 -> col 0
  else if (pos >= 13 && pos <= 18)
    col = pos - 13; // n=13 -> col 0
  else col = pos - 13; // n=24 -> col 11

  const indexFor = (top: boolean, c: number): PointIndex | null => {
    if (c < 0 || c > 11) return null;
    if (top) {
      // Top row left-to-right: 13..24
      return (13 + c) as PointIndex;
    }
    // Bottom row left-to-right: 12 11 10 9 8 7 | 6 5 4 3 2 1
    if (c <= 5) return (12 - c) as PointIndex;
    return (12 - c) as PointIndex; // 12-6=6, 12-11=1 — covers the right half too
  };

  switch (key) {
    case 'ArrowLeft': {
      if (col === 0) return null;
      return indexFor(isTopRow, col - 1);
    }
    case 'ArrowRight': {
      // Crossing the bar: col 5 -> bar -> col 6.
      if (col === 5) return 'bar';
      if (col === 11) return null;
      return indexFor(isTopRow, col + 1);
    }
    case 'ArrowUp': {
      if (isTopRow) return null;
      return indexFor(true, col);
    }
    case 'ArrowDown': {
      if (!isTopRow) return null;
      return indexFor(false, col);
    }
    default:
      return null;
  }
}
