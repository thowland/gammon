import type { ReactElement } from 'react';
import { canOfferDouble, type CubeOwner, type CubeValue } from '../rules/match';
import { traditionalColors as colors } from '../themes/traditional';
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
 * Doubling cube glyph — ADR-0020.
 *
 * Painted on the central bar. Position encodes ownership:
 *   - `'center'` → middle of the bar (between the two halves).
 *   - `'white'` → bottom of the bar (white's home side).
 *   - `'black'` → top of the bar.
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
  const playableHeight = BOARD_HEIGHT - TOP_MARGIN * 2;
  let y: number;
  if (owner === 'center') {
    y = TOP_MARGIN + (playableHeight - CUBE_SIZE) / 2;
  } else if (owner === 'black') {
    y = TOP_MARGIN + 12;
  } else {
    y = BOARD_HEIGHT - TOP_MARGIN - CUBE_SIZE - 12;
  }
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
