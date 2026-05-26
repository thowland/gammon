import type { ReactElement } from 'react';
import type { Side } from '../rules/board';
import { FILTER_IDS, GRADIENT_IDS } from '../themes';
import { traditionalColors as colors } from '../themes/traditional';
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
 * One checker, drawn as a wooden disc.
 *
 * Sprint 9 visual: radial gradient + an inner rim circle, all wrapped
 * in a `<g>` with the soft-shadow filter so the checker reads as a
 * turned wooden piece rather than a flat dot. The actual pointer
 * surface is the outer circle; the rim and gradient are decorative.
 *
 * **ADR-0015.** This component is now used ONLY for the drag-ghost
 * checker that tracks the cursor while the user is mid-drag. Real
 * board checkers live in {@link CheckersLayer} so each disc keeps a
 * stable DOM identity across `MoveChecker` dispatches and the CSS
 * `transition: transform` rule on `.gammon-checker` produces a slide
 * rather than a teleport. The drag-ghost path doesn't need that
 * stability (the ghost is mounted only while the drag is active and
 * its motion is driven by pointer events at every frame, not by a CSS
 * transition), so it keeps using this component.
 */
export function Checker({
  cx,
  cy,
  side,
  selected = false,
  ghost = false,
}: CheckerProps): ReactElement {
  const fill =
    side === 'white' ? `url(#${GRADIENT_IDS.checkerWhite})` : `url(#${GRADIENT_IDS.checkerBlack})`;
  const rimColor = side === 'white' ? colors.checker.white.rim : colors.checker.black.rim;
  const stroke = selected
    ? colors.accent.selection
    : ghost
      ? 'var(--gammon-ghost-checker-stroke)'
      : rimColor;
  const opacity = ghost ? 0.6 : 1;
  return (
    <g
      className="gammon-checker"
      data-checker-side={side}
      data-testid={ghost ? 'checker-ghost' : `checker-${side}`}
      filter={ghost ? undefined : `url(#${FILTER_IDS.checkerShadow})`}
      pointerEvents={ghost ? 'none' : 'auto'}
      opacity={opacity}
    >
      {/* Outer disc with the wooden gradient. */}
      <circle
        cx={cx}
        cy={cy}
        r={CHECKER_RADIUS}
        fill={fill}
        stroke={stroke}
        strokeWidth={selected ? 3 : 1.2}
      />
      {/* Inner ring — purely decorative, suggests a turned ridge. */}
      <circle
        cx={cx}
        cy={cy}
        r={Math.max(2, CHECKER_RADIUS - 4)}
        fill="none"
        stroke={rimColor}
        strokeOpacity={0.45}
        strokeWidth={0.8}
        pointerEvents="none"
      />
    </g>
  );
}
