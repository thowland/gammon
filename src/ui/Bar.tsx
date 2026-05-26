import type { ReactElement } from 'react';
import type { SideBucket } from '../rules/board';
import { GRADIENT_IDS } from '../themes';
import { traditionalColors as colors } from '../themes/traditional';
import {
  BAR_WIDTH,
  BOARD_HEIGHT,
  OFF_TRAY_WIDTH,
  POINT_WIDTH,
  TOP_MARGIN,
  positionTestId,
} from './layout';

export interface BarProps {
  readonly bar: SideBucket;
  readonly selected: boolean;
}

/**
 * The central bar — where hit checkers go.
 *
 * Sprint 9 visual: a darker wooden gradient (three-stop horizontal
 * shading) so the bar reads as a carved channel between the two
 * halves. A subtle highlight line down the centre adds depth.
 *
 * **ADR-0015 (slide animation fix).** Bar checkers are no longer a
 * child of this component — they live in the flat {@link CheckersLayer}
 * group at the SVG root so each disc keeps a stable DOM identity
 * across moves and the CSS `transform` transition produces a slide
 * rather than a teleport. The `bar` prop is kept on the component
 * surface so the slot label can still drive any per-position chrome
 * the future may want.
 */
export function Bar({ bar, selected }: BarProps): ReactElement {
  void bar;
  const x = OFF_TRAY_WIDTH + 6 * POINT_WIDTH;
  return (
    <g
      data-position="bar"
      data-testid={positionTestId('bar')}
      data-selected={selected ? 'true' : 'false'}
    >
      <rect
        x={x}
        y={TOP_MARGIN}
        width={BAR_WIDTH}
        height={BOARD_HEIGHT - TOP_MARGIN * 2}
        fill={`url(#${GRADIENT_IDS.bar})`}
        stroke={selected ? colors.accent.selection : 'var(--gammon-svg-border-strong)'}
        strokeWidth={selected ? 3 : 1}
        data-testid="bar-rect"
      />
      {/* Subtle centre line for depth. */}
      <line
        x1={x + BAR_WIDTH / 2}
        y1={TOP_MARGIN + 6}
        x2={x + BAR_WIDTH / 2}
        y2={BOARD_HEIGHT - TOP_MARGIN - 6}
        stroke="var(--gammon-svg-border-faint)"
        strokeWidth={0.6}
        pointerEvents="none"
      />
    </g>
  );
}
