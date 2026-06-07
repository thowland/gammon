import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { Dice, DieValue } from '../dice/dice';
import type { Side } from '../rules/board';
import { FILTER_IDS, GRADIENT_IDS } from '../themes';
import { cssVar } from '../themes/cssVars';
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
   * Action the dice tray click should trigger, drives the pulsing
   * "actionable" ring around the dice:
   *   - 'end-turn' — human has consumed every legal play; clicking
   *     commits the turn.
   *   - 'roll'     — opponent just finished and the human hasn't rolled
   *     yet; clicking the stale opponent dice rolls a fresh pair.
   *   - 'flip'     — speed-play: clicking swaps which die is "next".
   *   - null       — no action, no ring.
   * The actual click hit-rect is rendered separately by `Board` (see
   * `DiceClickArea`) AFTER the per-position hit areas so it sits on
   * top of them — the bar hit area otherwise covers the centre of
   * the board and would intercept the click first.
   */
  readonly action?: DiceAction | null;
  /**
   * ADR-0026: ordered remaining dice values. When provided and non-
   * empty, drives the displayed die order (so a FlipDice action
   * visually swaps the dice). Index 0 is the "next" die — the one a
   * speed-play tap will consume — and gets a highlight ring when
   * `highlightNext` is true.
   */
  readonly nextDice?: ReadonlyArray<DieValue> | null;
  /** ADR-0026: render a highlight ring around the left (next) die. */
  readonly highlightNext?: boolean;
}

export type DiceAction = 'end-turn' | 'roll' | 'flip';

/** Geometry of the dice region — shared by `DiceTray` (the visual)
 *  and `DiceEndTurnHitArea` (the click target rendered separately by
 *  Board so it sits above the per-position hit areas). */
export function diceTrayHitRect(): {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
} {
  const cx = OFF_TRAY_WIDTH + 6 * POINT_WIDTH + BAR_WIDTH / 2;
  const cy = BOARD_HEIGHT / 2;
  const size = 36;
  const gap = 14;
  const padding = 8;
  const w = size * 2 + gap;
  return {
    x: cx - w / 2 - padding,
    y: cy - size / 2 - padding,
    width: w + padding * 2,
    height: size + padding * 2,
  };
}

export interface DiceClickAreaProps {
  readonly action: DiceAction;
  readonly onClick: () => void;
}

/** Click target for "click the dice to {end turn | roll | flip}." Rendered by
 *  Board AFTER all per-position hit areas so it sits on top of the
 *  bar / off hit areas which would otherwise intercept the click. */
export function DiceClickArea({ action, onClick }: DiceClickAreaProps): ReactElement {
  const r = diceTrayHitRect();
  const label = action === 'end-turn' ? 'End turn' : action === 'flip' ? 'Swap dice' : 'Roll dice';
  return (
    <rect
      data-testid="dice-click-hit"
      data-action={action}
      x={r.x}
      y={r.y}
      width={r.width}
      height={r.height}
      fill="transparent"
      className="gammon-clickable"
      onClick={onClick}
      aria-label={label}
      role="button"
    />
  );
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
  action = null,
  nextDice = null,
  highlightNext = false,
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

  return (
    <g data-testid="dice-tray" data-side={renderedSide} data-stale={stale ? 'true' : 'false'}>
      {/* Pulsing gold ring around the dice when the tray is clickable.
          The actual click hit-rect is rendered separately by Board
          (see `DiceClickArea`) so it sits above the per-position hit
          areas — the bar hit area covers the centre of the board and
          would otherwise intercept the click first. */}
      {action !== null ? (
        <rect
          className="gammon-dice-action-ring"
          data-testid="dice-action-ring"
          data-action={action}
          {...diceTrayHitRect()}
          rx={8}
          ry={8}
          fill="none"
          stroke="var(--gammon-accent-selection)"
          strokeWidth={2}
          pointerEvents="none"
        />
      ) : null}
      {renderedDice
        ? (() => {
            // ADR-0026: when `nextDice` is supplied, render in that
            // order (so flipping the dice visually swaps them) and
            // dim consumed dice. Defaults — keep original d1/d2.
            let leftValue: DieValue = renderedDice.d1;
            let rightValue: DieValue = renderedDice.d2;
            let leftConsumed = false;
            let rightConsumed = false;
            if (!stale && nextDice && nextDice.length > 0) {
              leftValue = nextDice[0]!;
              if (nextDice.length >= 2) {
                rightValue = nextDice[1]!;
              } else {
                // One die remaining; figure out which value was consumed.
                const consumedValue =
                  renderedDice.d1 === leftValue ? renderedDice.d2 : renderedDice.d1;
                rightValue = consumedValue;
                rightConsumed = true;
              }
            } else if (!stale && nextDice && nextDice.length === 0) {
              // Both dice consumed — render dimmed.
              leftConsumed = true;
              rightConsumed = true;
            }
            const leftX = cx - size - gap / 2;
            const rightX = cx + gap / 2;
            return (
              <g opacity={stale ? 0.55 : 1}>
                <Die
                  x={leftX}
                  y={cy - size / 2}
                  size={size}
                  value={leftValue}
                  side={renderedSide}
                  testId="die-1"
                  tumbleKey={tumbleKey}
                  consumed={leftConsumed}
                />
                <Die
                  x={rightX}
                  y={cy - size / 2}
                  size={size}
                  value={rightValue}
                  side={renderedSide}
                  testId="die-2"
                  tumbleKey={tumbleKey}
                  consumed={rightConsumed}
                />
                {highlightNext && !stale && nextDice && nextDice.length > 0 && !leftConsumed ? (
                  <rect
                    data-testid="dice-next-highlight"
                    x={leftX - 3}
                    y={cy - size / 2 - 3}
                    width={size + 6}
                    height={size + 6}
                    rx={7}
                    ry={7}
                    fill="none"
                    stroke="var(--gammon-accent-selection)"
                    strokeWidth={1.5}
                    pointerEvents="none"
                  />
                ) : null}
              </g>
            );
          })()
        : null}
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
  readonly consumed?: boolean;
}

function Die({
  x,
  y,
  size,
  value,
  side,
  testId,
  tumbleKey,
  consumed = false,
}: DieProps): ReactElement {
  // The `key` prop forces a remount on each fresh tumble, restarting
  // the CSS animation.
  const tumble = tumbleKey > 0;
  const palette =
    side === 'white'
      ? { border: cssVar('diceWhiteBorder'), pip: cssVar('diceWhitePip') }
      : { border: cssVar('diceBlackBorder'), pip: cssVar('diceBlackPip') };
  const gradientId = side === 'white' ? GRADIENT_IDS.dice : GRADIENT_IDS.diceDark;
  return (
    <g
      key={`${testId}-${tumbleKey}`}
      className={tumble ? 'gammon-die tumbling' : 'gammon-die'}
      data-testid={testId}
      data-die-value={value}
      data-side={side}
      data-consumed={consumed ? 'true' : 'false'}
      opacity={consumed ? 0.4 : 1}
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
