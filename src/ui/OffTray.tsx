import type { ReactElement } from 'react';
import type { SideBucket } from '../rules/board';
import { GRADIENT_IDS } from '../themes';
import { traditionalColors as colors } from '../themes/traditional';
import { offTrayGeometry, positionTestId } from './layout';

export interface OffTrayProps {
  readonly off: SideBucket;
  /** True when 'off' is the currently selected position. */
  readonly selected: boolean;
}

/**
 * Two off-trays — left tray for black bear-off, right tray for white.
 *
 * Sprint 9 visual: each tray uses the wooden off-tray gradient and
 * carries an inner inset rim for depth. The `position-off` group is
 * still a single group (the data model uses one `off` bucket per side
 * — the visual two-tray split is purely presentational).
 *
 * **ADR-0015 (slide animation fix).** Off-tray checkers are no longer
 * a child of this component — they live in the flat
 * {@link CheckersLayer} group at the SVG root so each disc keeps a
 * stable DOM identity across bear-off moves and the CSS `transform`
 * transition produces a slide rather than a teleport.
 */
export function OffTray({ off, selected }: OffTrayProps): ReactElement {
  void off;
  const whiteTray = offTrayGeometry('white');
  const blackTray = offTrayGeometry('black');
  const stroke = selected ? colors.accent.selection : 'var(--gammon-svg-border-strong)';
  const strokeWidth = selected ? 3 : 1;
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
        fill={`url(#${GRADIENT_IDS.offTray})`}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
      {/* Inner inset, makes the tray look recessed. */}
      <rect
        x={blackTray.x + 4}
        y={blackTray.y + 4}
        width={blackTray.width - 8}
        height={blackTray.height - 8}
        fill={colors.offTray.inner}
        opacity={0.55}
      />
      <rect
        x={whiteTray.x}
        y={whiteTray.y}
        width={whiteTray.width}
        height={whiteTray.height}
        fill={`url(#${GRADIENT_IDS.offTray})`}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
      <rect
        x={whiteTray.x + 4}
        y={whiteTray.y + 4}
        width={whiteTray.width - 8}
        height={whiteTray.height - 8}
        fill={colors.offTray.inner}
        opacity={0.55}
      />
    </g>
  );
}
