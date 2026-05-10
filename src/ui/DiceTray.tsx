import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { Dice, DieValue } from '../dice/dice';
import { FILTER_IDS, GRADIENT_IDS } from '../themes';
import { traditionalColors as colors } from '../themes/traditional';
import { BAR_WIDTH, BOARD_HEIGHT, OFF_TRAY_WIDTH, POINT_WIDTH } from './layout';

export interface DiceTrayProps {
  readonly dice: Dice | null;
  /**
   * Sprint 8: the dice rolled by the previous side. Rendered as a
   * faded "previous roll" pair next to the current dice, so the
   * human can see what the AI rolled even after the AI's turn ends.
   * Visible only while the current side has not yet rolled this
   * turn (`dice === null`).
   */
  readonly previousDice?: Dice | null;
}

/**
 * Dice display, drawn near the centre of the board.
 *
 * Sprint 9 visual:
 *   - dice render with a subtle vertical gradient and a soft drop
 *     shadow (SVG filter), so they sit on the surface rather than
 *     floating;
 *   - on a fresh roll, the dice play a brief tumble animation
 *     (~400ms) before settling — implemented via a CSS keyframe on
 *     a `tumbling` class flagged for the duration of the animation,
 *     keyed off transitions of `dice` from null → value.
 */
export function DiceTray({ dice, previousDice = null }: DiceTrayProps): ReactElement {
  // Anchor near the centre of the playing field, just inside the bar.
  const cx = OFF_TRAY_WIDTH + 6 * POINT_WIDTH + BAR_WIDTH / 2;
  const cy = BOARD_HEIGHT / 2;
  const size = 36;
  const gap = 14;
  const showPrevious = dice === null && previousDice !== null;
  // Previous dice render below the main pair, smaller and faded.
  const prevSize = 24;
  const prevY = cy + size / 2 + 12;

  // Tumble animation flag. We trigger a tumble each time `dice`
  // transitions from null to a value (i.e. a fresh roll). The flag
  // auto-clears after the animation duration.
  const [tumbleKey, setTumbleKey] = useState(0);
  const prevDiceRef = useRef<Dice | null>(dice);
  useEffect(() => {
    const wasNull = prevDiceRef.current === null;
    const isNow = dice !== null;
    if (wasNull && isNow) {
      setTumbleKey((k) => k + 1);
    }
    prevDiceRef.current = dice;
  }, [dice]);

  return (
    <g data-testid="dice-tray">
      <Die
        x={cx - size - gap / 2}
        y={cy - size / 2}
        size={size}
        value={dice?.d1 ?? null}
        testId="die-1"
        tumbleKey={tumbleKey}
      />
      <Die
        x={cx + gap / 2}
        y={cy - size / 2}
        size={size}
        value={dice?.d2 ?? null}
        testId="die-2"
        tumbleKey={tumbleKey}
      />
      {showPrevious && previousDice ? (
        <g className="previous-dice" data-testid="previous-dice" opacity={0.5} pointerEvents="none">
          <Die
            x={cx - prevSize - gap / 2}
            y={prevY}
            size={prevSize}
            value={previousDice.d1}
            testId="previous-die-1"
            tumbleKey={0}
          />
          <Die
            x={cx + gap / 2}
            y={prevY}
            size={prevSize}
            value={previousDice.d2}
            testId="previous-die-2"
            tumbleKey={0}
          />
        </g>
      ) : null}
    </g>
  );
}

interface DieProps {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly value: DieValue | null;
  readonly testId: string;
  readonly tumbleKey: number;
}

function Die({ x, y, size, value, testId, tumbleKey }: DieProps): ReactElement {
  // The `key` prop forces a remount on each fresh tumble, restarting
  // the CSS animation. We only attach the tumbling class when the die
  // has a value (an empty placeholder shouldn't tumble).
  const tumble = value !== null && tumbleKey > 0;
  return (
    <g
      key={`${testId}-${tumbleKey}`}
      className={tumble ? 'gammon-die tumbling' : 'gammon-die'}
      data-testid={testId}
      data-die-value={value ?? ''}
      filter={value !== null ? `url(#${FILTER_IDS.diceShadow})` : undefined}
    >
      <rect
        x={x}
        y={y}
        width={size}
        height={size}
        rx={5}
        ry={5}
        fill={`url(#${GRADIENT_IDS.dice})`}
        stroke={colors.dice.border}
        strokeWidth={1}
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
  const r = Math.max(2, Math.floor(size / 11));
  return (
    <g pointerEvents="none">
      {PIP_LAYOUT[value].map(([fx, fy], i) => (
        <circle key={i} cx={x + fx * size} cy={y + fy * size} r={r} fill={colors.dice.pip} />
      ))}
    </g>
  );
}
