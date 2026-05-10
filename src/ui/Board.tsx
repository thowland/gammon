import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactElement,
} from 'react';
import { type PointIndex, type Position, isPointIndex, isPosition } from '../rules/board';
import { legalDestinationsFrom } from '../rules/moves';
import { GRADIENT_IDS } from '../themes';
import { useGameDispatch, useGameState } from './GameProvider';
import { Bar } from './Bar';
import { BoardDefs } from './BoardDefs';
import { Checker } from './Checker';
import { DiceTray } from './DiceTray';
import { OffTray } from './OffTray';
import { Point } from './Point';
import { ShowMovesOverlay } from './ShowMovesOverlay';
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

  const positionFromEvent = useCallback((e: PointerEvent<SVGSVGElement>): Position | null => {
    // Walk up the DOM tree from the actual event target to find the
    // nearest ancestor carrying `data-position`.
    let node: Element | null = e.target as Element;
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
      const currentSelection = selectionRef.current;
      // If we already had a selection and tap a different position,
      // treat this pointerdown as the click-and-click commit.
      if (currentSelection !== null && currentSelection !== pos) {
        dispatch({ type: 'MoveChecker', from: currentSelection, to: pos });
        setDrag(null);
        return;
      }
      // Otherwise, this is a select / drag-start.
      dispatch({ type: 'SelectSource', position: pos });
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
    [cursorInSvg, dispatch, positionFromEvent, setDrag, state.humanSide, state.sideToMove]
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
      // Active drag -> commit on release target.
      if (current.active) {
        const target = positionFromEvent(e);
        if (target !== null && target !== current.source) {
          dispatch({ type: 'MoveChecker', from: current.source, to: target });
        } else {
          dispatch({ type: 'ClearSelection' });
        }
      }
      // Non-drag click: leave the SelectSource result intact so the next
      // click can act as the destination.
      setDrag(null);
    },
    [dispatch, positionFromEvent, setDrag]
  );

  const handlePointerCancel = useCallback((): void => {
    setDrag(null);
  }, [setDrag]);

  // Compute side currently held by drag-ghost, if any.
  const ghostSide = drag?.active && state.sideToMove ? state.sideToMove : null;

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

  return (
    <svg
      ref={svgRef}
      role="img"
      aria-label="Backgammon board"
      viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`}
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid meet"
      style={{ touchAction: 'none', userSelect: 'none', display: 'block' }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      data-testid="board-svg"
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

      <DiceTray dice={state.dice} previousDice={state.previousDice} />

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
          stroke={glowSide === 'white' ? '#a8d8a8' : '#d8a8a8'}
          strokeWidth={2}
          opacity={0.85}
          pointerEvents="none"
          style={
            {
              '--gammon-glow-color': glowSide === 'white' ? '#a8d8a8' : '#d8a8a8',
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

      {/* Generous square hit areas overlaying narrow point triangles so
          touch-sized fingers can land moves. Drawn last (above triangles
          but pointer-events-only — no fill so they don't visually obscure). */}
      {Array.from({ length: 24 }, (_, i) => {
        const idx = (i + 1) as PointIndex;
        return <PointHitArea key={`hit-${idx}`} index={idx} legalTarget={legalTargets.has(idx)} />;
      })}

      {/* Visible CHECKER_RADIUS reference for layout asserts in tests */}
      <desc>checker-radius:{CHECKER_RADIUS}</desc>
    </svg>
  );
}

interface PointHitAreaProps {
  readonly index: PointIndex;
  readonly legalTarget: boolean;
}

/**
 * Invisible rectangular hit area covering the full column for a point,
 * so dropping a checker anywhere over the column counts. The triangle
 * itself is what gets visually highlighted; this rect handles touch
 * forgiveness.
 *
 * Sprint 3 surfaces the legal-target state via `data-legal-target`
 * for tests; the visual highlight lives on the underlying `Point`.
 */
function PointHitArea({ index, legalTarget }: PointHitAreaProps): ReactElement {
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
      data-testid={`hit-${index}`}
      data-legal-target={legalTarget ? 'true' : 'false'}
      pointerEvents="all"
    />
  );
}
