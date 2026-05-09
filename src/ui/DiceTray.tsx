import type { ReactElement } from 'react';
import type { Dice, DieValue } from '../dice/dice';
import { BAR_WIDTH, BOARD_HEIGHT, OFF_TRAY_WIDTH, POINT_WIDTH } from './layout';

export interface DiceTrayProps {
  readonly dice: Dice | null;
}

/**
 * Dice display, drawn next to the bar so it sits in the centre of the
 * board. Renders a placeholder pair of empty squares before the first
 * roll.
 */
export function DiceTray({ dice }: DiceTrayProps): ReactElement {
  // Anchor near the centre of the playing field, just inside the bar.
  const cx = OFF_TRAY_WIDTH + 6 * POINT_WIDTH + BAR_WIDTH / 2;
  const cy = BOARD_HEIGHT / 2;
  const size = 36;
  const gap = 14;
  return (
    <g data-testid="dice-tray">
      <Die
        x={cx - size - gap / 2}
        y={cy - size / 2}
        size={size}
        value={dice?.d1 ?? null}
        testId="die-1"
      />
      <Die x={cx + gap / 2} y={cy - size / 2} size={size} value={dice?.d2 ?? null} testId="die-2" />
    </g>
  );
}

interface DieProps {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly value: DieValue | null;
  readonly testId: string;
}

function Die({ x, y, size, value, testId }: DieProps): ReactElement {
  return (
    <g data-testid={testId} data-die-value={value ?? ''}>
      <rect
        x={x}
        y={y}
        width={size}
        height={size}
        rx={4}
        fill="#fff"
        stroke="#222"
        strokeWidth={1.5}
      />
      {value === null ? (
        <text
          x={x + size / 2}
          y={y + size / 2}
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={14}
          fill="#888"
        >
          –
        </text>
      ) : (
        renderPips(x, y, size, value)
      )}
    </g>
  );
}

const PIP_LAYOUT: Record<DieValue, ReadonlyArray<readonly [number, number]>> = {
  1: [[0.5, 0.5]],
  2: [
    [0.25, 0.25],
    [0.75, 0.75],
  ],
  3: [
    [0.25, 0.25],
    [0.5, 0.5],
    [0.75, 0.75],
  ],
  4: [
    [0.25, 0.25],
    [0.75, 0.25],
    [0.25, 0.75],
    [0.75, 0.75],
  ],
  5: [
    [0.25, 0.25],
    [0.75, 0.25],
    [0.5, 0.5],
    [0.25, 0.75],
    [0.75, 0.75],
  ],
  6: [
    [0.25, 0.25],
    [0.75, 0.25],
    [0.25, 0.5],
    [0.75, 0.5],
    [0.25, 0.75],
    [0.75, 0.75],
  ],
};

function renderPips(x: number, y: number, size: number, value: DieValue): ReactElement {
  const r = Math.max(2, Math.floor(size / 12));
  return (
    <g pointerEvents="none">
      {PIP_LAYOUT[value].map(([fx, fy], i) => (
        <circle key={i} cx={x + fx * size} cy={y + fy * size} r={r} fill="#222" />
      ))}
    </g>
  );
}
