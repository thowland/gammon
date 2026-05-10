import type { ReactElement } from 'react';

export type StatusKind = 'info' | 'warn' | 'error';

export interface StatusMessageProps {
  readonly text: string | null;
  readonly kind?: StatusKind;
}

/**
 * Inline status strip rendered in the header next to the hamburger menu.
 *
 * Surfaces transient gameplay messages: "no legal moves with this roll",
 * "couldn't use a die", "that move isn't legal". Persists until the next
 * meaningful state change (per the layout refactor — ADR-0016). When
 * `text` is null the area collapses but reserves layout space so the
 * header doesn't reflow as messages come and go.
 */
export function StatusMessage({ text, kind = 'info' }: StatusMessageProps): ReactElement {
  return (
    <div
      className="gammon-status-message"
      data-testid="status-message"
      data-kind={kind}
      data-empty={text === null ? 'true' : 'false'}
      role="status"
      aria-live="polite"
    >
      {text ?? ''}
    </div>
  );
}
