import type { ReactElement } from 'react';
import type { SideBucket } from '../rules/board';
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
 * The central bar — where hit checkers go. Sprint 2 has no actual hits
 * yet, so this typically renders empty; including the component now
 * keeps the layout right and the e2e selectors stable.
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
        fill="#7a4f2a"
        stroke={selected ? '#2266dd' : '#222'}
        strokeWidth={selected ? 3 : 1}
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
