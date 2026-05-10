import type { ReactElement } from 'react';
import type { SideBucket } from '../rules/board';
import { GRADIENT_IDS } from '../themes';
import { traditionalColors as colors } from '../themes/traditional';
import { Checker } from './Checker';
import {
  BAR_WIDTH,
  BOARD_HEIGHT,
  OFF_TRAY_WIDTH,
  POINT_WIDTH,
  TOP_MARGIN,
  barCenter,
  barStackY,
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
 */
export function Bar({ bar, selected }: BarProps): ReactElement {
  const center = barCenter();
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
        stroke={selected ? colors.accent.selection : 'rgba(0,0,0,0.6)'}
        strokeWidth={selected ? 3 : 1}
        data-testid="bar-rect"
      />
      {/* Subtle centre line for depth. */}
      <line
        x1={x + BAR_WIDTH / 2}
        y1={TOP_MARGIN + 6}
        x2={x + BAR_WIDTH / 2}
        y2={BOARD_HEIGHT - TOP_MARGIN - 6}
        stroke="rgba(0,0,0,0.35)"
        strokeWidth={0.6}
        pointerEvents="none"
      />
      {Array.from({ length: bar.white }, (_, i) => (
        <Checker key={`white-bar-${i}`} cx={center.x} cy={barStackY('white', i)} side="white" />
      ))}
      {Array.from({ length: bar.black }, (_, i) => (
        <Checker key={`black-bar-${i}`} cx={center.x} cy={barStackY('black', i)} side="black" />
      ))}
    </g>
  );
}
