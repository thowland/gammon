import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { Dice, DieValue } from '../dice/dice';
import type { Side } from '../rules/board';
import { FILTER_IDS, GRADIENT_IDS } from '../themes';
import { traditionalColors as colors } from '../themes/traditional';
import { BAR_WIDTH, BOARD_HEIGHT, OFF_TRAY_WIDTH, POINT_WIDTH } from './layout';

export interface DiceTrayProps {
  readonly dice: Dice | null;
  /**
   * The side that rolled the current dice (also the side-to-move when
   * dice are non-null). Used to colour-code the dice — ivory for
   * white, dark walnut for black. When `dice === null` this prop has
   * no visible effect (the dice render nothing in that state).
   */
  readonly side: Side;
}

/**
 * Dice display, drawn near the centre of the board.
 *
 * Sprint 11 fit-and-finish (ADR-0014):
 *   - When `dice === null` we render NOTHING in the dice slot — no
 *     placeholder rect, no "–" character. The slot keeps its layout
 *     anchor (so other elements don't reflow) but is visually empty.
 *   - The dice are colour-coded by the side that rolled them. White
 *     player rolls ivory dice with dark pips (the prior look); black
 *     player rolls dark walnut dice with cream pips. The colour is the
 *     "whose roll is this" cue that replaces the old separate "previous
 *     dice" tray.
 *
 * Visual primitives unchanged from Sprint 9:
 *   - dice render with a subtle vertical gradient and a soft drop
 *     shadow (SVG filter), so they sit on the surface rather than
 *     floating;
 *   - on a fresh roll, the dice play a brief tumble animation
 *     (~400 ms) before settling — implemented via a CSS keyframe on
 *     a `tumbling` class flagged for the duration of the animation,
 *     keyed off transitions of `dice` from null → value.
 */
export function DiceTray({ dice, side }: DiceTrayProps): ReactElement {
  // Anchor near the centre of the playing field, just inside the bar.
  const cx = OFF_TRAY_WIDTH + 6 * POINT_WIDTH + BAR_WIDTH / 2;
  const cy = BOARD_HEIGHT / 2;
  const size = 36;
  const gap = 14;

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

  // When dice are null we still render the wrapper <g> (so tests can
  // find it and so the document order stays stable) but the children
  // are empty. No placeholder rects, no "–" glyph.
  return (
    <g data-testid="dice-tray" data-side={side}>
      {dice ? (
        <>
          <Die
            x={cx - size - gap / 2}
            y={cy - size / 2}
            size={size}
            value={dice.d1}
            side={side}
            testId="die-1"
            tumbleKey={tumbleKey}
          />
          <Die
            x={cx + gap / 2}
            y={cy - size / 2}
            size={size}
            value={dice.d2}
            side={side}
            testId="die-2"
            tumbleKey={tumbleKey}
          />
        </>
      ) : null}
    </g>
  );
}

interface DieProps {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly value: DieValue;
  readonly side: Side;
  readonly testId: string;
  readonly tumbleKey: number;
}

function Die({ x, y, size, value, side, testId, tumbleKey }: DieProps): ReactElement {
  // The `key` prop forces a remount on each fresh tumble, restarting
  // the CSS animation.
  const tumble = tumbleKey > 0;
  const palette = side === 'white' ? colors.dice.white : colors.dice.black;
  const gradientId = side === 'white' ? GRADIENT_IDS.dice : GRADIENT_IDS.diceDark;
  return (
    <g
      key={`${testId}-${tumbleKey}`}
      className={tumble ? 'gammon-die tumbling' : 'gammon-die'}
      data-testid={testId}
      data-die-value={value}
      data-side={side}
      filter={`url(#${FILTER_IDS.diceShadow})`}
    >
      <rect
        x={x}
        y={y}
        width={size}
        height={size}
        rx={5}
        ry={5}
        fill={`url(#${gradientId})`}
        stroke={palette.border}
        strokeWidth={1}
      />
      {renderPips(x, y, size, value, palette.pip)}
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

function renderPips(
  x: number,
  y: number,
  size: number,
  value: DieValue,
  pipColor: string
): ReactElement {
  const r = Math.max(2, Math.floor(size / 11));
  return (
    <g pointerEvents="none">
      {PIP_LAYOUT[value].map(([fx, fy], i) => (
        <circle key={i} cx={x + fx * size} cy={y + fy * size} r={r} fill={pipColor} />
      ))}
    </g>
  );
}
