import type { ReactElement } from 'react';
import type { Position } from '../rules/board';
import type { SingleMove } from '../rules/moves';
import { distinctLegalEndPositions } from '../rules/turnPlay';
import { useGameState } from './GameProvider';
import {
  BAR_WIDTH,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  OFF_TRAY_WIDTH,
  POINT_HEIGHT,
  POINT_WIDTH,
  TOP_MARGIN,
  pointGeometry,
} from './layout';

/**
 * Show Moves overlay — Sprint 8 (PRD §3.4 / §3.6).
 *
 * Renders one set of arrows per distinct legal resulting position
 * for the current `(board, side, dice)` triple. The rules engine
 * exposes {@link distinctLegalEndPositions} for exactly this purpose;
 * the overlay simply maps each `representativePath` (a list of
 * `SingleMove` values) into SVG arrows.
 *
 * Each candidate end-position renders in a distinct hue — chosen
 * from a small palette by index — so overlapping arrows from
 * different candidates are visually distinguishable. No animation
 * (Sprint 9 polish).
 *
 * Coordinate strategy: each `Position` (1..24, 'bar', 'off') is
 * mapped to an `(x, y)` point at the centre of its visual area:
 *
 *   - Numbered points use {@link pointGeometry} and the midpoint of
 *     the triangle column.
 *   - The bar uses the centre of the bar zone.
 *   - The off-tray uses the centre of the side's tray.
 *
 * Arrows are simple straight lines with arrowheads via SVG markers.
 */
export function ShowMovesOverlay(): ReactElement | null {
  const state = useGameState();
  // Show only when:
  //   - Show Moves is toggled on (`showMoves` provider state),
  //   - It's the human's turn,
  //   - The dice have been rolled.
  // The overlay is purely informational; we still respect the AI's
  // visibility rules (it doesn't see the human's potential plays).
  // The flag itself lives in component-local state in `App.tsx` /
  // `Controls.tsx`; this component is rendered conditionally by the
  // parent so its mount/unmount equates to "on/off".
  if (state.dice === null) return null;
  if (state.sideToMove !== state.humanSide) return null;

  const ends = distinctLegalEndPositions(state.board, state.sideToMove, state.dice);
  if (ends.length === 0) return null;

  return (
    <g
      className="show-moves-overlay"
      data-testid="show-moves-overlay"
      data-distinct-count={String(ends.length)}
      pointerEvents="none"
    >
      <defs>
        <marker
          id="show-moves-arrowhead"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" />
        </marker>
      </defs>
      {ends.map((cand, idx) => (
        <g
          key={idx}
          className="show-moves-candidate"
          data-testid={`show-moves-candidate-${idx}`}
          data-candidate-index={String(idx)}
          color={paletteFor(idx)}
        >
          {cand.representativePath.map((move, j) => (
            <Arrow key={j} move={move} testId={`show-moves-arrow-${idx}-${j}`} />
          ))}
        </g>
      ))}
    </g>
  );
}

interface ArrowProps {
  readonly move: SingleMove;
  readonly testId: string;
}

function Arrow({ move, testId }: ArrowProps): ReactElement {
  const from = positionCentre(move.from);
  const to = positionCentre(move.to);
  return (
    <line
      x1={from.x}
      y1={from.y}
      x2={to.x}
      y2={to.y}
      stroke="currentColor"
      strokeWidth={2.5}
      strokeOpacity={0.75}
      markerEnd="url(#show-moves-arrowhead)"
      data-testid={testId}
      data-from={String(move.from)}
      data-to={String(move.to)}
    />
  );
}

/**
 * Centre point on the SVG canvas for a logical board position.
 *
 * - Numbered points: centre of the triangle column at half its height
 *   so arrows aren't anchored at the very tip.
 * - Bar: centre of the bar zone.
 * - Off: centre of whichever off-tray belongs to the moving side.
 *   Both off-trays exist on the canvas; the move's source side tells
 *   us which one. We approximate: for a `'off'` destination the
 *   movement is always toward the bear-off edge, so we pick the
 *   right tray for white (high to low) and left for black. The
 *   Sprint 8 overlay doesn't try to be exact in that asymmetric
 *   detail — the arrowhead arriving "at the off-tray" is sufficient
 *   visual information.
 */
function positionCentre(pos: Position): { x: number; y: number } {
  if (pos === 'bar') {
    return {
      x: OFF_TRAY_WIDTH + 6 * POINT_WIDTH + BAR_WIDTH / 2,
      y: BOARD_HEIGHT / 2,
    };
  }
  if (pos === 'off') {
    // Phase 1: aim for the right tray (white's bear-off). Sprint 9
    // can route per-side; the overlay still reads "toward the
    // bear-off edge" either way.
    return {
      x: BOARD_WIDTH - OFF_TRAY_WIDTH / 2,
      y: TOP_MARGIN + POINT_HEIGHT,
    };
  }
  const geom = pointGeometry(pos);
  return {
    x: geom.centerX,
    y: (geom.baseY + geom.tipY) / 2,
  };
}

const PALETTE: readonly string[] = [
  '#1f78b4',
  '#33a02c',
  '#e31a1c',
  '#ff7f00',
  '#6a3d9a',
  '#b15928',
  '#a6cee3',
  '#b2df8a',
];

function paletteFor(index: number): string {
  return PALETTE[index % PALETTE.length]!;
}
