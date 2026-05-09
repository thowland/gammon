import type { ReactElement } from 'react';
import type { PointIndex, PointState } from '../rules/board';
import { Checker } from './Checker';
import {
  CHECKER_RADIUS,
  POINT_WIDTH,
  checkerStackY,
  pointGeometry,
  positionTestId,
} from './layout';

export interface PointProps {
  readonly index: PointIndex;
  readonly state: PointState;
  readonly selected: boolean;
  /** True when this point is a legal destination for the current selection. */
  readonly legalTarget?: boolean;
}

/**
 * One numbered point: a triangle and a stack of up to N checkers.
 *
 * Pointer events are handled by the Board's root `<svg>` element via
 * delegation; this component is a leaf renderer plus the `data-position`
 * hook the delegating handler uses to identify the target point.
 *
 * Sprint 3 adds the `legalTarget` prop: when set, the point renders a
 * coloured halo so tap-to-show-legal-destinations can highlight legal
 * targets without conflicting with the existing `selected` styling.
 */
export function Point({ index, state, selected, legalTarget = false }: PointProps): ReactElement {
  const geom = pointGeometry(index);
  const triangle = trianglePath(geom.x, geom.baseY, geom.tipY, POINT_WIDTH);
  // Alternate light/dark triangles based on parity (Sprint 9 polish-ready).
  const fill = index % 2 === 0 ? '#b58863' : '#f0d9b5';
  return (
    <g
      data-position={index}
      data-testid={positionTestId(index)}
      data-selected={selected ? 'true' : 'false'}
      data-legal-target={legalTarget ? 'true' : 'false'}
    >
      <path
        d={triangle}
        fill={fill}
        stroke={selected ? '#2266dd' : '#222'}
        strokeWidth={selected ? 3 : 1}
      />
      {/*
        Visible legal-target ring rendered as a small circle near the
        triangle tip. Sprint 9 will tune position and styling; for
        Sprint 3 this is just a clear, click-stable marker.
      */}
      {legalTarget ? (
        <circle
          cx={geom.centerX}
          cy={(geom.baseY + geom.tipY) / 2}
          r={CHECKER_RADIUS / 2}
          fill="#3aa14a"
          opacity={0.45}
          pointerEvents="none"
          data-testid={`legal-target-${index}`}
        />
      ) : null}
      <text
        x={geom.centerX}
        y={geom.pointsDown ? geom.baseY - 4 : geom.baseY + 14}
        textAnchor="middle"
        fontSize={12}
        fill="#333"
        pointerEvents="none"
      >
        {index}
      </text>
      {state.count > 0 && state.side ? renderStack(index, state.count, state.side) : null}
    </g>
  );
}

function trianglePath(x: number, baseY: number, tipY: number, width: number): string {
  const left = x;
  const right = x + width;
  const tipX = x + width / 2;
  return `M ${left} ${baseY} L ${right} ${baseY} L ${tipX} ${tipY} Z`;
}

function renderStack(index: PointIndex, count: number, side: 'white' | 'black'): ReactElement[] {
  const geom = pointGeometry(index);
  // Display up to 5 checkers; over 5 we render 5 and a count label.
  const visible = Math.min(count, 5);
  const elems: ReactElement[] = [];
  for (let i = 0; i < visible; i++) {
    elems.push(<Checker key={i} cx={geom.centerX} cy={checkerStackY(index, i)} side={side} />);
  }
  if (count > 5) {
    elems.push(
      <text
        key="count"
        x={geom.centerX}
        y={checkerStackY(index, 4)}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={14}
        fontWeight="bold"
        fill={side === 'white' ? '#3a2a1a' : '#f5f0e0'}
        pointerEvents="none"
      >
        {count}
      </text>
    );
  }
  return elems;
}
