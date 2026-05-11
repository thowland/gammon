import type { ReactElement } from 'react';

/**
 * Full-screen "rotate your phone" overlay — ADR-0018.
 *
 * The board's 3:2 landscape aspect ratio doesn't render usefully on a
 * narrow portrait viewport (~375 px wide × 800 px tall), and the
 * compact phone-landscape layout assumes the long axis runs sideways.
 * Rather than show a tiny board, we ask the user to rotate the phone.
 *
 * Visibility is purely CSS-driven: the overlay is always present in
 * the DOM (`<RotateHint />` always renders) and the
 * `.gammon-rotate-hint` rule shows/hides it based on
 * `(orientation: portrait) and (max-width: 500px)`. That keeps the
 * test surface stable and avoids re-renders on viewport flips.
 *
 * The installed PWA's manifest already declares
 * `orientation: landscape` (vite.config.ts), which prompts iOS to
 * rotate when the user launches from the Home Screen. This overlay
 * is the in-browser fallback for users who haven't installed yet,
 * plus a safety net for the rare case where a user manages to land
 * in portrait.
 */
export function RotateHint(): ReactElement {
  return (
    <div
      className="gammon-rotate-hint"
      data-testid="rotate-hint"
      role="alert"
      aria-live="assertive"
    >
      <div className="gammon-rotate-hint-card">
        {/* Simple phone-with-rotation-arrows glyph in CSS. */}
        <svg
          className="gammon-rotate-hint-icon"
          width="64"
          height="64"
          viewBox="0 0 64 64"
          aria-hidden="true"
        >
          <rect
            x="20"
            y="6"
            width="24"
            height="40"
            rx="4"
            ry="4"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <path
            d="M 14 36 Q 4 50 18 56 L 14 56 M 18 56 L 18 52"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <h2 className="gammon-rotate-hint-title">Turn your phone sideways</h2>
        <p className="gammon-rotate-hint-body">Gammon plays in landscape orientation.</p>
      </div>
    </div>
  );
}
