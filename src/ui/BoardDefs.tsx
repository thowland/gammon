import type { ReactElement } from 'react';
import { FILTER_IDS, GRADIENT_IDS } from '../themes';
import { cssVar } from '../themes/cssVars';

/**
 * SVG `<defs>` block — Sprint 9, updated by ADR-0023.
 *
 * Centralised gradient + filter definitions referenced by every visual
 * piece on the board. Gradient stops now reference theme colours via
 * CSS custom properties (`var(--gammon-*)`), so swapping themes only
 * requires updating the variables on `documentElement` — this block
 * does not need to re-render.
 *
 * Gradient flavours:
 *   - Linear vertical gradients on triangles to suggest inlay shading.
 *   - Radial gradients on checkers to suggest turned-wooden discs.
 *   - A repeating wood-grain striation on the frame.
 */
export function BoardDefs(): ReactElement {
  return (
    <defs>
      {/* Outer frame: wood grain rail. */}
      <linearGradient id={GRADIENT_IDS.frame} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={cssVar('frameLight')} />
        <stop offset="40%" stopColor={cssVar('frameMid')} />
        <stop offset="100%" stopColor={cssVar('frameDark')} />
      </linearGradient>

      {/* Inner playing surfaces (left and right halves). */}
      <linearGradient id={GRADIENT_IDS.surfaceLeft} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor={cssVar('surfaceLight')} />
        <stop offset="100%" stopColor={cssVar('surfaceDark')} />
      </linearGradient>
      <linearGradient id={GRADIENT_IDS.surfaceRight} x1="1" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={cssVar('surfaceLight')} />
        <stop offset="100%" stopColor={cssVar('surfaceDark')} />
      </linearGradient>

      {/* Triangles — four flavours: light/dark x pointing-down/pointing-up.
          The lighter end of the gradient is at the wide base; the darker
          end at the tip. This makes the triangles read like inlay. */}
      <linearGradient id={GRADIENT_IDS.pointLightDown} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={cssVar('pointLightTop')} />
        <stop offset="100%" stopColor={cssVar('pointLightBottom')} />
      </linearGradient>
      <linearGradient id={GRADIENT_IDS.pointLightUp} x1="0" y1="1" x2="0" y2="0">
        <stop offset="0%" stopColor={cssVar('pointLightTop')} />
        <stop offset="100%" stopColor={cssVar('pointLightBottom')} />
      </linearGradient>
      <linearGradient id={GRADIENT_IDS.pointDarkDown} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={cssVar('pointDarkTop')} />
        <stop offset="100%" stopColor={cssVar('pointDarkBottom')} />
      </linearGradient>
      <linearGradient id={GRADIENT_IDS.pointDarkUp} x1="0" y1="1" x2="0" y2="0">
        <stop offset="0%" stopColor={cssVar('pointDarkTop')} />
        <stop offset="100%" stopColor={cssVar('pointDarkBottom')} />
      </linearGradient>

      {/* Centre bar — three-stop vertical gradient suggesting a darker
          carved channel. */}
      <linearGradient id={GRADIENT_IDS.bar} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor={cssVar('barStart')} />
        <stop offset="50%" stopColor={cssVar('barMid')} />
        <stop offset="100%" stopColor={cssVar('barEnd')} />
      </linearGradient>

      {/* Off-tray — vertical wood grain with a darker inset rim. */}
      <linearGradient id={GRADIENT_IDS.offTray} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={cssVar('offTrayStart')} />
        <stop offset="100%" stopColor={cssVar('offTrayEnd')} />
      </linearGradient>

      {/* Checkers — radial gradient to suggest a turned wooden disc. */}
      <radialGradient id={GRADIENT_IDS.checkerWhite} cx="0.35" cy="0.35" r="0.7" fx="0.3" fy="0.3">
        <stop offset="0%" stopColor={cssVar('checkerWhiteHighlight')} />
        <stop offset="55%" stopColor={cssVar('checkerWhiteMid')} />
        <stop offset="100%" stopColor={cssVar('checkerWhiteShadow')} />
      </radialGradient>
      <radialGradient id={GRADIENT_IDS.checkerBlack} cx="0.35" cy="0.35" r="0.75" fx="0.3" fy="0.3">
        <stop offset="0%" stopColor={cssVar('checkerBlackHighlight')} />
        <stop offset="60%" stopColor={cssVar('checkerBlackMid')} />
        <stop offset="100%" stopColor={cssVar('checkerBlackShadow')} />
      </radialGradient>

      {/* Dice (white player) — ivory body, dark pips. Subtle vertical
          gradient suggests a turned face catching light. */}
      <linearGradient id={GRADIENT_IDS.dice} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={cssVar('diceWhiteStart')} />
        <stop offset="100%" stopColor={cssVar('diceWhiteEnd')} />
      </linearGradient>

      {/* Dice (black player) — dark walnut body, cream pips. Same
          gradient shape as the ivory die so the visual silhouette
          matches; only the colour changes. Drawn so the human can
          tell at a glance "the AI just rolled these" by colour. */}
      <linearGradient id={GRADIENT_IDS.diceDark} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={cssVar('diceBlackStart')} />
        <stop offset="100%" stopColor={cssVar('diceBlackEnd')} />
      </linearGradient>

      {/* Soft drop-shadow for checkers. SVG filter primitives — not
          a CSS filter, so the shadow scales with the SVG viewBox. */}
      <filter id={FILTER_IDS.checkerShadow} x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur in="SourceAlpha" stdDeviation="0.8" />
        <feOffset dx="0.4" dy="0.8" result="offsetBlur" />
        <feComponentTransfer>
          <feFuncA type="linear" slope="0.55" />
        </feComponentTransfer>
        <feMerge>
          <feMergeNode />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>

      {/* Drop shadow under each die, slightly larger than checkers. */}
      <filter id={FILTER_IDS.diceShadow} x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur in="SourceAlpha" stdDeviation="1.2" />
        <feOffset dx="0.6" dy="1.6" result="offsetBlur" />
        <feComponentTransfer>
          <feFuncA type="linear" slope="0.6" />
        </feComponentTransfer>
        <feMerge>
          <feMergeNode />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
  );
}
