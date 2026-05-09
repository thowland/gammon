import type { ReactElement } from 'react';
import type { SideBucket } from '../rules/board';
import { Checker } from './Checker';
import { offStackY, offTrayGeometry, positionTestId } from './layout';

export interface OffTrayProps {
  readonly off: SideBucket;
  /** True when 'off' is the currently selected position (rare in Sprint 2). */
  readonly selected: boolean;
}

/**
 * Two off-trays — left tray for black bear-off, right tray for white.
 *
 * Sprint 2 renders an empty tray by default. We keep the position
 * testid as `off` (singular) since the state model has only one `off`
 * bucket per side; the visual two-tray split is purely presentational.
 */
export function OffTray({ off, selected }: OffTrayProps): ReactElement {
  const whiteTray = offTrayGeometry('white');
  const blackTray = offTrayGeometry('black');
  return (
    <g
      data-position="off"
      data-testid={positionTestId('off')}
      data-selected={selected ? 'true' : 'false'}
    >
      <rect
        x={blackTray.x}
        y={blackTray.y}
        width={blackTray.width}
        height={blackTray.height}
        fill="#553319"
        stroke={selected ? '#2266dd' : '#222'}
        strokeWidth={selected ? 3 : 1}
      />
      <rect
        x={whiteTray.x}
        y={whiteTray.y}
        width={whiteTray.width}
        height={whiteTray.height}
        fill="#553319"
        stroke={selected ? '#2266dd' : '#222'}
        strokeWidth={selected ? 3 : 1}
      />
      {Array.from({ length: off.black }, (_, i) => (
        <Checker
          key={`black-off-${i}`}
          cx={blackTray.centerX}
          cy={offStackY('black', i)}
          side="black"
        />
      ))}
      {Array.from({ length: off.white }, (_, i) => (
        <Checker
          key={`white-off-${i}`}
          cx={whiteTray.centerX}
          cy={offStackY('white', i)}
          side="white"
        />
      ))}
    </g>
  );
}
