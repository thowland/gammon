import type { ReactElement } from 'react';
import type { CubeOwner, CubeValue } from '../rules/match';
import { traditionalColors as colors } from '../themes/traditional';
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
 * Read-only: doubling is offered via the Double button in
 * `<PrimaryActions />`, not by clicking the cube.
 */
export function Cube({ value, owner, pending }: CubeProps): ReactElement {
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
  return (
    <g
      data-testid="cube"
      data-cube-value={value}
      data-cube-owner={owner}
      data-cube-pending={pending ? 'true' : 'false'}
      pointerEvents="none"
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
      >
        {label}
      </text>
    </g>
  );
}
