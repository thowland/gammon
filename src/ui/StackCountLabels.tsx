/**
 * Stack count labels for visually capped checker columns (ADR-0015).
 *
 * Pre-refactor `Point.tsx` rendered up to 5 checkers per point and a
 * `<text>` label showing the total when the stack exceeded 5. With
 * the lifted-checkers architecture, the cap is implemented via
 * opacity-hide on slots with `stackIndex >= 5` (so they stay mounted
 * and animate cleanly when the stack shrinks back). The "N total"
 * label is now a separate overlay rendered here, indexed by board
 * position so it tracks point counts directly off the rules-engine
 * board.
 *
 * Rendered AFTER the `CheckersLayer` so the label paints on top of
 * the visible 5-th checker (mirroring the pre-refactor look — Point's
 * `renderStack` placed the label at index 4 with `dominantBaseline=
 * 'middle'`, on top of the 5-th disc).
 */

import type { ReactElement } from 'react';
import type { Board, PointIndex, Side, SideBucket } from '../rules/board';
import { traditionalColors as colors } from '../themes/traditional';
import {
  barCenter,
  barStackY,
  checkerStackY,
  offStackY,
  offTrayGeometry,
  pointGeometry,
} from './layout';

export interface StackCountLabelsProps {
  readonly board: Board;
}

export function StackCountLabels({ board }: StackCountLabelsProps): ReactElement {
  const labels: ReactElement[] = [];
  // Numbered points 1..24
  for (let n = 1 as number; n <= 24; n++) {
    const idx = n as PointIndex;
    const p = board.points[idx];
    if (!p || p.count <= 5 || p.side === null) continue;
    labels.push(pointLabel(idx, p.count, p.side));
  }
  // Bar — one column per side, can hold up to 15.
  pushBarLabel(labels, board.bar, 'white');
  pushBarLabel(labels, board.bar, 'black');
  // Off-tray — counts shown only when > 5 to mirror points.
  pushOffLabel(labels, board.off, 'white');
  pushOffLabel(labels, board.off, 'black');
  return <g data-testid="stack-count-labels">{labels}</g>;
}

function pointLabel(idx: PointIndex, count: number, side: Side): ReactElement {
  const geom = pointGeometry(idx);
  const labelColor = side === 'white' ? colors.checker.white.label : colors.checker.black.label;
  return (
    <text
      key={`point-${idx}`}
      x={geom.centerX}
      y={checkerStackY(idx, 4)}
      textAnchor="middle"
      dominantBaseline="middle"
      fontSize={14}
      fontWeight="bold"
      fill={labelColor}
      pointerEvents="none"
      data-testid={`stack-count-${idx}`}
    >
      {count}
    </text>
  );
}

function pushBarLabel(out: ReactElement[], bar: SideBucket, side: Side): void {
  const count = bar[side];
  if (count <= 5) return;
  const labelColor = side === 'white' ? colors.checker.white.label : colors.checker.black.label;
  // Anchor at the 5th visible position so the label paints on the
  // visible top disc, exactly as the pre-refactor Point used to.
  out.push(
    <text
      key={`bar-${side}`}
      x={barCenterX()}
      y={barStackY(side, 4)}
      textAnchor="middle"
      dominantBaseline="middle"
      fontSize={14}
      fontWeight="bold"
      fill={labelColor}
      pointerEvents="none"
      data-testid={`stack-count-bar-${side}`}
    >
      {count}
    </text>
  );
}

function pushOffLabel(out: ReactElement[], off: SideBucket, side: Side): void {
  const count = off[side];
  if (count <= 5) return;
  const labelColor = side === 'white' ? colors.checker.white.label : colors.checker.black.label;
  const tray = offTrayGeometry(side);
  out.push(
    <text
      key={`off-${side}`}
      x={tray.centerX}
      y={offStackY(side, 4)}
      textAnchor="middle"
      dominantBaseline="middle"
      fontSize={14}
      fontWeight="bold"
      fill={labelColor}
      pointerEvents="none"
      data-testid={`stack-count-off-${side}`}
    >
      {count}
    </text>
  );
}

function barCenterX(): number {
  return barCenter().x;
}
