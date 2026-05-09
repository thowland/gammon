import type { ReactElement } from 'react';
import type { Side } from '../rules/board';
import { CHECKER_RADIUS } from './layout';

export interface CheckerProps {
  readonly cx: number;
  readonly cy: number;
  readonly side: Side;
  readonly selected?: boolean;
  /** When true, the checker is the drag-ghost and doesn't intercept events. */
  readonly ghost?: boolean;
}

/**
 * One checker, drawn as an SVG circle.
 *
 * Visual polish (wood-grain fills, shadows, etc.) is Sprint 9. This
 * component intentionally renders a flat fill so it's legible in tests.
 */
export function Checker({
  cx,
  cy,
  side,
  selected = false,
  ghost = false,
}: CheckerProps): ReactElement {
  const fill = side === 'white' ? '#f5f0e0' : '#3a2a1a';
  const stroke = selected ? '#2266dd' : ghost ? '#888' : '#222';
  const opacity = ghost ? 0.6 : 1;
  return (
    <circle
      cx={cx}
      cy={cy}
      r={CHECKER_RADIUS}
      fill={fill}
      stroke={stroke}
      strokeWidth={selected ? 3 : 1.5}
      opacity={opacity}
      data-testid={ghost ? 'checker-ghost' : `checker-${side}`}
      pointerEvents={ghost ? 'none' : 'auto'}
    />
  );
}
