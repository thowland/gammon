import type { KeyboardEvent, ReactElement } from 'react';
import type { PointIndex, PointState } from '../rules/board';
import { GRADIENT_IDS } from '../themes';
import { traditionalColors as colors } from '../themes/traditional';
import { useAIPreview } from './AIPreviewContext';
import { Checker } from './Checker';
import {
  CHECKER_RADIUS,
  POINT_HEIGHT,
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
  /**
   * Sprint 10: keyboard handler. Receives the keyboard event when the
   * user presses a key while this point's hit area has focus. The Board
   * orchestrator decides which keys are meaningful (Enter / Space /
   * Arrow / Escape).
   */
  readonly onKeyDown?: (e: KeyboardEvent<SVGElement>, index: PointIndex) => void;
}

/**
 * One numbered point: a triangle and a stack of up to N checkers.
 *
 * Pointer events are handled by the Board's root `<svg>` element via
 * delegation; this component is a leaf renderer plus the `data-position`
 * hook the delegating handler uses to identify the target point.
 *
 * Sprint 9 visual: each triangle uses one of four gradients
 * (`light`/`dark` x `pointing-down`/`pointing-up`) registered in
 * `BoardDefs`, so the colour reads as inlay rather than flat fill. The
 * legal-target ring still renders in the accent green; selected
 * borders use the warm accent gold.
 *
 * Sprint 10: the visual triangle is a pure leaf renderer; keyboard
 * focus is hosted on the larger {@link PointHitArea} rectangle (in
 * Board.tsx) so the focusable element matches the touch target. We
 * still surface a focus-ring style on the `<g>` via `data-focused`
 * for visual feedback when the hit area is focused (the focus-within
 * pseudo class keeps the styling local).
 */
export function Point({ index, state, selected, legalTarget = false }: PointProps): ReactElement {
  const geom = pointGeometry(index);
  const triangle = trianglePath(geom.x, geom.baseY, geom.tipY, POINT_WIDTH);
  const isLight = index % 2 === 1;
  const fill = `url(#${gradientIdFor(isLight, geom.pointsDown)})`;
  // ADR-0013: ephemeral AI move-preview cue. The cue is **distinct in
  // colour** from the user-driven selection (warm gold) and legal-target
  // (sage green); see `--gammon-ai-preview-color` in styles.css.
  const aiPreview = useAIPreview();
  const aiPreviewKind: 'source' | 'destination' | null =
    aiPreview && aiPreview.position === index ? aiPreview.kind : null;
  return (
    <g
      data-position={index}
      data-testid={positionTestId(index)}
      data-selected={selected ? 'true' : 'false'}
      data-legal-target={legalTarget ? 'true' : 'false'}
      data-point-shade={isLight ? 'light' : 'dark'}
      data-ai-preview={aiPreviewKind ?? ''}
    >
      <path
        d={triangle}
        fill={fill}
        stroke={selected ? colors.accent.selection : 'rgba(0,0,0,0.4)'}
        strokeWidth={selected ? 3 : 0.6}
        data-testid={`triangle-${index}`}
      />
      {/*
        Legal-target ring — a halo at the base of the triangle so it
        doesn't fight with stacked checkers.
      */}
      {legalTarget ? (
        <circle
          cx={geom.centerX}
          cy={(geom.baseY + geom.tipY) / 2}
          r={CHECKER_RADIUS / 2}
          fill={colors.accent.legalTarget}
          opacity={0.55}
          pointerEvents="none"
          data-testid={`legal-target-${index}`}
        />
      ) : null}
      {/*
        AI move-preview overlay — ADR-0013.

        Rendered as a coloured-stroke rectangle covering the point's
        column so it reads as "the AI's eye is here", regardless of the
        triangle's pointing direction. We use a per-cycle remount via
        the `key` prop so the CSS animation fires fresh each time the
        cue appears (otherwise the second source-flash on the same
        point during a doubles turn would not retrigger the keyframe).
        Colour comes from `--gammon-ai-preview-color` in styles.css —
        kept distinct from selection (gold) and legal-target (green).
      */}
      {aiPreviewKind ? (
        <rect
          key={`${aiPreviewKind}-${index}`}
          x={geom.x + 1}
          y={Math.min(geom.baseY, geom.tipY)}
          width={POINT_WIDTH - 2}
          height={POINT_HEIGHT}
          rx={4}
          ry={4}
          fill="none"
          stroke="var(--gammon-ai-preview-color, #4cc4ff)"
          strokeWidth={aiPreviewKind === 'source' ? 4 : 3}
          opacity={aiPreviewKind === 'source' ? 0.95 : 0.7}
          className={
            aiPreviewKind === 'source'
              ? 'gammon-ai-preview-source'
              : 'gammon-ai-preview-destination'
          }
          data-ai-preview={aiPreviewKind}
          data-testid={`ai-preview-${index}`}
          pointerEvents="none"
        />
      ) : null}
      <text
        x={geom.centerX}
        y={geom.pointsDown ? geom.baseY - 4 : geom.baseY + 14}
        textAnchor="middle"
        fontSize={11}
        fill={colors.point.numberLabel}
        opacity={0.7}
        pointerEvents="none"
      >
        {index}
      </text>
      {state.count > 0 && state.side ? renderStack(index, state.count, state.side) : null}
    </g>
  );
}

function gradientIdFor(isLight: boolean, pointsDown: boolean): string {
  if (isLight) return pointsDown ? GRADIENT_IDS.pointLightDown : GRADIENT_IDS.pointLightUp;
  return pointsDown ? GRADIENT_IDS.pointDarkDown : GRADIENT_IDS.pointDarkUp;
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
    const labelColor = side === 'white' ? colors.checker.white.label : colors.checker.black.label;
    elems.push(
      <text
        key="count"
        x={geom.centerX}
        y={checkerStackY(index, 4)}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={14}
        fontWeight="bold"
        fill={labelColor}
        pointerEvents="none"
      >
        {count}
      </text>
    );
  }
  return elems;
}
