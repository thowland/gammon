import type { ReactElement } from 'react';
import { canOfferDouble, type CubeOwner, type CubeValue } from '../rules/match';
import { traditionalColors as colors } from '../themes/traditional';
import { diceTrayHitRect } from './DiceTray';
import { useGameDispatch, useGameState } from './GameProvider';
import { BAR_WIDTH, BOARD_HEIGHT, OFF_TRAY_WIDTH, POINT_WIDTH, TOP_MARGIN } from './layout';

export interface CubeProps {
  readonly value: CubeValue;
  readonly owner: CubeOwner;
  /** True iff an offer is pending — render with a glow to draw attention. */
  readonly pending: boolean;
}

const CUBE_SIZE = 44;
/**
 * Vertical gap between the centered cube and the dice tray. Both share
 * the bar's vertical centerline, so the centered cube would otherwise
 * paint directly on top of the dice (regression noted 2026-05-25).
 */
const CUBE_DICE_GAP = 10;
/** Distance from the top/bottom of the bar to an owned cube. */
const CUBE_EDGE_OFFSET = 12;

/**
 * Compute the cube's y-coordinate. Owner encodes vertical placement:
 *
 *   - `'black'` → near the top of the bar (small offset from frame).
 *   - `'white'` → near the bottom of the bar (white's home side).
 *   - `'center'` → above the dice tray on the bar. The bar's true
 *     center is occupied by the dice region, so we cannot also paint
 *     the cube there. "Center" is therefore visually upper-mid on the
 *     bar — distinct from both owned positions and clear of the dice.
 *
 * Exported for the regression test that asserts the cube and dice
 * tray rects never intersect.
 */
export function cubeYForOwner(owner: CubeOwner): number {
  if (owner === 'black') return TOP_MARGIN + CUBE_EDGE_OFFSET;
  if (owner === 'white') return BOARD_HEIGHT - TOP_MARGIN - CUBE_SIZE - CUBE_EDGE_OFFSET;
  const dice = diceTrayHitRect();
  return dice.y - CUBE_DICE_GAP - CUBE_SIZE;
}

/**
 * Doubling cube glyph — ADR-0020.
 *
 * Painted on the central bar. Position encodes ownership; see
 * {@link cubeYForOwner}.
 *
 * Clickable when the human may offer a double (cube enabled, human's
 * turn before rolling, no offer pending, human owns or shares the
 * cube). Tapping dispatches `OfferDouble`. Otherwise it's inert.
 */
export function Cube({ value, owner, pending }: CubeProps): ReactElement {
  const state = useGameState();
  const dispatch = useGameDispatch();

  const isHumanTurn = state.sideToMove === state.humanSide;
  const gameOver = state.gameResult !== null;
  const diceRolled = state.dice !== null;
  const offerable =
    state.settings.cubeEnabled &&
    !diceRolled &&
    isHumanTurn &&
    !gameOver &&
    canOfferDouble(state.match, state.humanSide);

  const x = OFF_TRAY_WIDTH + 6 * POINT_WIDTH + (BAR_WIDTH - CUBE_SIZE) / 2;
  const y = cubeYForOwner(owner);
  // Cube displays the value-to-play. The center-1 cube is conventionally
  // unmarked; we still show "1" so the cube is identifiable to new players.
  const label = String(value);
  const offer = (): void => {
    if (offerable) dispatch({ type: 'OfferDouble' });
  };
  return (
    <g
      data-testid="cube"
      data-cube-value={value}
      data-cube-owner={owner}
      data-cube-pending={pending ? 'true' : 'false'}
      data-cube-offerable={offerable ? 'true' : 'false'}
      style={{ cursor: offerable ? 'pointer' : 'default' }}
      // When the cube isn't offerable, let pointer events fall through
      // to the bar hit area underneath so clicks in the cube's small
      // footprint still register as bar selection / drag-target. When
      // it IS offerable, the cube captures the click and dispatches.
      pointerEvents={offerable ? 'all' : 'none'}
      onPointerDown={offerable ? offer : undefined}
      onKeyDown={
        offerable
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                offer();
              }
            }
          : undefined
      }
      tabIndex={offerable ? 0 : -1}
      role={offerable ? 'button' : undefined}
      aria-label={offerable ? `Offer double to ${value * 2}` : undefined}
    >
      <rect
        x={x}
        y={y}
        width={CUBE_SIZE}
        height={CUBE_SIZE}
        rx={6}
        ry={6}
        fill={colors.checker.white.mid}
        stroke={pending ? colors.accent.selection : colors.checker.white.rim}
        strokeWidth={pending ? 3 : 1.5}
      />
      <text
        x={x + CUBE_SIZE / 2}
        y={y + CUBE_SIZE / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={20}
        fontWeight="700"
        fill={colors.checker.white.label}
        pointerEvents="none"
      >
        {label}
      </text>
    </g>
  );
}
