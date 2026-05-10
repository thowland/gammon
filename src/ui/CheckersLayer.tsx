/**
 * Flat overlay group rendering every checker disc on the board (ADR-0015).
 *
 * Each `<g class="gammon-checker">` is rendered as a child of THIS
 * component, not of the position group it belongs to. Its
 * `transform` attribute is a `translate(x, y)` whose target updates
 * when the underlying slot moves between positions. Because the DOM
 * element identity is stable across the move (same React `key`, same
 * SVG group), the CSS `transition: transform` rule on
 * `.gammon-checker` interpolates smoothly between the source and
 * destination coordinates — the move animates as a slide rather than
 * a teleport.
 *
 * The slots-to-coordinates mapping comes from `slotCoordinates` in
 * `layout.ts`; the slot identities themselves are managed by
 * `checkerSlots.ts`. This component is purely a render leaf: given a
 * `Slots` array, draw 30 SVG groups in stable order.
 *
 * **Visible-stack cap (ADR-0015 §5).** The pre-refactor `Point.tsx`
 * rendered at most 5 checkers per point and a count label for stacks
 * larger than 5. We preserve that look here by HIDING (opacity 0)
 * any slot whose `stackIndex` is >= 5 rather than removing it from
 * the DOM. Removing it would re-introduce the unmount-remount
 * problem when the count drops back below 6 and the previously-
 * hidden slot needs to re-appear: a re-mount means starting the CSS
 * transition origin at the destination coordinates, so the move
 * after the re-mount would teleport.
 */

import type { CSSProperties, ReactElement } from 'react';
import type { Side } from '../rules/board';
import { FILTER_IDS, GRADIENT_IDS } from '../themes';
import { traditionalColors as colors } from '../themes/traditional';
import type { Slot, Slots } from './checkerSlots';
import { CHECKER_RADIUS, slotCoordinates } from './layout';

export interface CheckersLayerProps {
  readonly slots: Slots;
  /**
   * Optional set of (side, position) pairs whose top checker carries
   * `data-hit-to-bar="true"` so the existing 250 ms hit transition
   * applies. The marker is set for one render; the parent should
   * clear it after the transition completes (or, simpler, on the
   * next render — a one-render flag).
   */
  readonly hitToBarMarker?: ReadonlySet<string> | null;
}

/** Stable count-label key — overlay anchored at point's centre. */
function visibleAt(slot: Slot): boolean {
  return slot.stackIndex < 5;
}

export function CheckersLayer({ slots, hitToBarMarker = null }: CheckersLayerProps): ReactElement {
  return (
    <g data-testid="checkers-layer" data-checkers-layer="true">
      {slots.map((slot) => {
        const { x, y } = slotCoordinates(slot.position, slot.stackIndex, slot.side);
        const visible = visibleAt(slot);
        const fill =
          slot.side === 'white'
            ? `url(#${GRADIENT_IDS.checkerWhite})`
            : `url(#${GRADIENT_IDS.checkerBlack})`;
        const rimColor =
          slot.side === 'white' ? colors.checker.white.rim : colors.checker.black.rim;
        const isHitToBar =
          hitToBarMarker?.has(`${slot.side}|${String(slot.position)}|${slot.stackIndex}`) ?? false;
        // Position is set via the CSS `transform` property (in `style`)
        // rather than the SVG `transform` attribute. Safari/WebKit
        // animates CSS transitions on the *property* but NOT on the
        // *attribute* — using the attribute causes checkers to
        // teleport on iPad/macOS Safari while Chrome interpolated
        // correctly. CSS transform on `<g>` uses the SVG user-space
        // coordinate system, so px units == viewBox units.
        const style: CSSProperties = {
          transform: `translate(${x}px, ${y}px)`,
          opacity: visible ? 1 : 0,
        };
        return (
          <g
            key={slot.id}
            className="gammon-checker"
            data-checker-side={slot.side}
            data-checker-id={slot.id}
            data-position={String(slot.position)}
            data-stack-index={slot.stackIndex}
            data-testid={`checker-${slot.side}`}
            data-hit-to-bar={isHitToBar ? 'true' : undefined}
            style={style}
            // Pointer events are routed by the SVG root using
            // `data-position` on the hit-area rectangles. The checker
            // itself doesn't need to intercept events; making it
            // non-interactive avoids the visible disc grabbing focus
            // away from the underlying hit rect.
            pointerEvents="none"
            filter={`url(#${FILTER_IDS.checkerShadow})`}
          >
            {/* Outer disc with the wooden gradient. */}
            <circle
              cx={0}
              cy={0}
              r={CHECKER_RADIUS}
              fill={fill}
              stroke={rimColor}
              strokeWidth={1.2}
            />
            {/* Inner ring — purely decorative, suggests a turned ridge. */}
            <circle
              cx={0}
              cy={0}
              r={Math.max(2, CHECKER_RADIUS - 4)}
              fill="none"
              stroke={rimColor}
              strokeOpacity={0.45}
              strokeWidth={0.8}
            />
          </g>
        );
      })}
    </g>
  );
}

export type { Side };
