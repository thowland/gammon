import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { Dice, DieValue } from '../dice/dice';
import type { Side } from '../rules/board';
import { FILTER_IDS, GRADIENT_IDS } from '../themes';
import { traditionalColors as colors } from '../themes/traditional';
import { BAR_WIDTH, BOARD_HEIGHT, OFF_TRAY_WIDTH, POINT_WIDTH } from './layout';

export interface DiceTrayProps {
  /** Current turn's roll. Null until the active side rolls. */
  readonly dice: Dice | null;
  /**
   * Side associated with `dice` — drives the colour. When `dice` is
   * null this prop has no visible effect.
   */
  readonly side: Side;
  /**
   * Previous turn's roll, preserved by the reducer on `EndTurn` so we
   * can keep the opponent's dice on the table until the player rolls
   * again. Shown only when `dice` is null and `previousDice` is set.
   */
  readonly previousDice?: Dice | null;
  /**
   * Side that rolled `previousDice`. Required if `previousDice` is
   * non-null so the dice carry the right colour cue.
   */
  readonly previousSide?: Side;
  /**
   * When true, the dice tray itself becomes a click target that fires
   * `onEndTurn` — same effect as pressing the Done button. Used after
   * the human has consumed every legal play of the turn so they can
   * commit straight from the dice without travelling to the header.
   */
  readonly endTurnEnabled?: boolean;
  /** Click handler used when `endTurnEnabled` is true. */
  readonly onEndTurn?: () => void;
}

/**
 * Dice display, drawn near the centre of the board.
 *
 * Behaviour:
 *   - When `dice` is set, render this turn's roll in the active side's
 *     colour.
 *   - When `dice` is null but `previousDice` is set, render the
 *     previous turn's roll dimmed and in the previous side's colour
 *     (so the opponent's roll stays visible until the player rolls
 *     again — UX requested in 2026-05-11 follow-up).
 *   - When `endTurnEnabled` is true, an invisible hit rect over the
 *     dice region intercepts clicks and fires `onEndTurn` (same as
 *     pressing Done). A subtle pulsing ring around the dice tells the
 *     user the dice are now actionable.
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
export function DiceTray({
  dice,
  side,
  previousDice = null,
  previousSide,
  endTurnEnabled = false,
  onEndTurn,
}: DiceTrayProps): ReactElement {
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

  // Resolve which dice (if any) to render and the corresponding side.
  // Current dice take priority; otherwise show the previous roll dimly.
  let renderedDice: Dice | null = null;
  let renderedSide: Side = side;
  let stale = false;
  if (dice) {
    renderedDice = dice;
    renderedSide = side;
  } else if (previousDice && previousSide) {
    renderedDice = previousDice;
    renderedSide = previousSide;
    stale = true;
  }

  // Dice region geometry — used for the click hit-rect when end-turn
  // is enabled and for the actionable-state ring.
  const trayWidth = size * 2 + gap;
  const trayHeight = size;
  const trayX = cx - trayWidth / 2;
  const trayY = cy - trayHeight / 2;
  const padding = 8;

  const interactive = endTurnEnabled && onEndTurn !== undefined;

  return (
    <g data-testid="dice-tray" data-side={renderedSide} data-stale={stale ? 'true' : 'false'}>
      {/* Pulsing ring around the dice when clickable as end-turn. */}
      {interactive ? (
        <rect
          className="gammon-dice-action-ring"
          data-testid="dice-end-turn-ring"
          x={trayX - padding}
          y={trayY - padding}
          width={trayWidth + padding * 2}
          height={trayHeight + padding * 2}
          rx={8}
          ry={8}
          fill="none"
          stroke="#f4d35e"
          strokeWidth={2}
          pointerEvents="none"
        />
      ) : null}
      {renderedDice ? (
        <g opacity={stale ? 0.55 : 1}>
          <Die
            x={cx - size - gap / 2}
            y={cy - size / 2}
            size={size}
            value={renderedDice.d1}
            side={renderedSide}
            testId="die-1"
            tumbleKey={tumbleKey}
          />
          <Die
            x={cx + gap / 2}
            y={cy - size / 2}
            size={size}
            value={renderedDice.d2}
            side={renderedSide}
            testId="die-2"
            tumbleKey={tumbleKey}
          />
        </g>
      ) : null}
      {/* Click hit-rect — last so it sits above the dice. Transparent
          (no fill) but `pointerEvents` enables click capture. */}
      {interactive ? (
        <rect
          data-testid="dice-end-turn-hit"
          x={trayX - padding}
          y={trayY - padding}
          width={trayWidth + padding * 2}
          height={trayHeight + padding * 2}
          fill="transparent"
          style={{ cursor: 'pointer' }}
          onClick={onEndTurn}
          aria-label="End turn"
          role="button"
        />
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
