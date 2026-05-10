import { useEffect, useRef, type ReactElement } from 'react';
import { useGameState } from './GameProvider';

/**
 * Move log side panel — Sprint 8 (PRD §3.6), revised in Sprint 11
 * fit-and-finish (ADR-0014).
 *
 * Renders every committed turn this game in standard backgammon
 * notation, newest at the bottom. The decision to render newest-at-
 * the-bottom (versus newest-at-top) follows how a paper score sheet
 * is read — top-to-bottom in temporal order; the matching e2e tests
 * assume this convention. The container is `aria-live="polite"` so
 * a screen reader hears each new entry as it lands (Sprint 10
 * extends a11y; this is the cheap baseline).
 *
 * Sprint 11 ADR-0014:
 *   - The panel is no longer collapsible from the UI. The Settings
 *     toggle (`settings.moveLogVisible`) still hides it for power
 *     users — default is visible.
 *   - The list's `<ol>` is `tabindex="0"` so keyboard users can
 *     scroll through history with arrow keys / PageUp / PageDown.
 *   - On every new entry the list auto-scrolls to the bottom so the
 *     player always sees the latest turn. `prefers-reduced-motion`
 *     short-circuits the smooth-scroll behaviour to an instant jump.
 *
 * Visibility is controlled by `settings.moveLogVisible`. When hidden,
 * the component returns null so the layout collapses.
 */
export function MoveLog(): ReactElement | null {
  const state = useGameState();
  const listRef = useRef<HTMLOListElement>(null);
  const lastLength = useRef<number>(0);

  // Auto-scroll to the bottom on every new entry. Respect
  // prefers-reduced-motion by switching to instant on reduce.
  useEffect(() => {
    const len = state.moveLog.length;
    if (len === lastLength.current) return;
    lastLength.current = len;
    const list = listRef.current;
    if (!list) return;
    let reduceMotion = false;
    try {
      reduceMotion = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    } catch {
      reduceMotion = false;
    }
    try {
      list.scrollTo({
        top: list.scrollHeight,
        behavior: reduceMotion ? 'auto' : 'smooth',
      });
    } catch {
      // Older jsdom versions don't implement scrollTo with options.
      list.scrollTop = list.scrollHeight;
    }
  }, [state.moveLog.length]);

  if (!state.settings.moveLogVisible) return null;
  return (
    <aside className="move-log" data-testid="move-log" aria-label="Move log" aria-live="polite">
      <h2 className="move-log-heading">Move log</h2>
      {state.moveLog.length === 0 ? (
        <p className="move-log-empty" data-testid="move-log-empty">
          No moves yet.
        </p>
      ) : (
        <ol
          ref={listRef}
          className="move-log-list"
          data-testid="move-log-list"
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- intentional. ADR-0014: the move log is a fixed-height scrolling region; making it focusable lets keyboard users scroll history with arrow / PageUp / PageDown / Home / End. UXD §G.1 / §G.4 specify this affordance.
          tabIndex={0}
          aria-label="Move log entries"
        >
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
