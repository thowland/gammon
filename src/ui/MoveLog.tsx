import type { ReactElement } from 'react';
import { useGameState } from './GameProvider';

/**
 * Move log side panel — Sprint 8 (PRD §3.6).
 *
 * Renders every committed turn this game in standard backgammon
 * notation, newest at the bottom. The decision to render newest-at-
 * the-bottom (versus newest-at-top) follows how a paper score sheet
 * is read — top-to-bottom in temporal order; the matching e2e tests
 * assume this convention. The container is `aria-live="polite"` so
 * a screen reader hears each new entry as it lands (Sprint 10
 * extends a11y; this is the cheap baseline).
 *
 * Visibility is controlled by `settings.moveLogVisible`. When hidden,
 * the component returns null so the layout collapses.
 */
export function MoveLog(): ReactElement | null {
  const state = useGameState();
  if (!state.settings.moveLogVisible) return null;
  return (
    <aside className="move-log" data-testid="move-log" aria-label="Move log" aria-live="polite">
      <h2 className="move-log-heading">Move log</h2>
      {state.moveLog.length === 0 ? (
        <p className="move-log-empty" data-testid="move-log-empty">
          No moves yet.
        </p>
      ) : (
        <ol className="move-log-list" data-testid="move-log-list">
          {state.moveLog.map((entry, i) => (
            <li
              key={i}
              className="move-log-entry"
              data-testid={`move-log-entry-${i}`}
              data-index={String(i)}
            >
              <span className="move-log-turn">{i + 1}.</span>{' '}
              <span className="move-log-text">{entry}</span>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
