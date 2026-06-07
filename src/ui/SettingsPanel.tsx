import { useEffect, useRef, useState, type ReactElement } from 'react';
import { ALL_STRATEGY_IDS } from '../ai';
import type { AIStrategyId } from '../ai/strategy';
import { ALL_THEME_IDS, type Theme } from '../state/settings';
import { APP_VERSION } from '../version';
import { THEME_LABELS } from '../themes';
import { useGameDispatch, useGameState } from './GameProvider';
import { useFocusTrap } from './useFocusTrap';
import { ResetStatsDialog } from './ResetStatsDialog';

/** Match-length options matching the Sprint 7 selector. */
const MATCH_LENGTH_OPTIONS: readonly number[] = [1, 3, 5, 7, 9, 11];

/**
 * The named sections of the Settings modal that callers can deep-
 * link into via `defaultSection`. ADR-0014: the hamburger menu's
 * "Stats" item opens this modal scrolled to the stats section.
 */
export type SettingsSection = 'game' | 'display' | 'stats';

export interface SettingsPanelProps {
  /** True iff the panel is open (rendered as a modal). */
  readonly open: boolean;
  /** Closes the panel. */
  readonly onClose: () => void;
  /**
   * Which section to scroll into view on open. Defaults to `'game'`
   * (the topmost section). The hamburger menu's "Stats" item passes
   * `'stats'` so the player lands directly on the stats list.
   * ADR-0014, resolved Q1.
   */
  readonly defaultSection?: SettingsSection;
}

/**
 * Settings panel — Sprint 8 (PRD §3.6).
 *
 * Modal overlay containing:
 *   - AI difficulty (also lives in `Controls.tsx` for quick access).
 *   - Match length (only enabled before any game has finished —
 *     mirrors the rule from ADR-0008 / Sprint 7).
 *   - Pip count visibility.
 *   - Move log visibility.
 *   - Sound enabled (Phase 2 will wire actual audio).
 *   - Theme — Phase 1 ships only "Traditional"; rendered read-only.
 *   - Stats: per-difficulty totals + a Reset Stats button.
 *
 * Persistence: settings are part of `GameState`, so the existing
 * `saveGame` effect on every state change covers this with no extra
 * wiring.
 *
 * Closing on Escape / outside-click is implemented inline rather
 * than via a portal/library — Phase 1 keeps the surface small.
 */
export function SettingsPanel({
  open,
  onClose,
  defaultSection = 'game',
}: SettingsPanelProps): ReactElement | null {
  const state = useGameState();
  const dispatch = useGameDispatch();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [resetDialogOpen, setResetDialogOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Sprint 10: trap focus inside the dialog while it's open.
  useFocusTrap(dialogRef, open);

  // ADR-0014 Q1: deep-link to a specific section when opened from a
  // menu item that targets it (e.g. "Stats"). We scroll the matching
  // <section id="settings-{section}"> into view on mount.
  useEffect(() => {
    if (!open) return;
    if (defaultSection === 'game') return; // default — no scroll needed
    const target = dialogRef.current?.querySelector<HTMLElement>(`#settings-${defaultSection}`);
    if (target && typeof target.scrollIntoView === 'function') {
      try {
        target.scrollIntoView({ block: 'start', behavior: 'auto' });
      } catch {
        // ignore — jsdom may not implement smooth scroll
      }
    }
  }, [open, defaultSection]);

  if (!open) return null;

  const matchTargetDisabled = state.match.score.white !== 0 || state.match.score.black !== 0;

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events,jsx-a11y/no-static-element-interactions -- backdrop dismissal is supplementary; keyboard users dismiss via Escape (handled in useEffect above) or the Close button.
    <div
      className="settings-panel-backdrop"
      data-testid="settings-panel-backdrop"
      onClick={(e) => {
        // Close when clicking the backdrop but not the dialog itself.
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="settings-panel"
        role="dialog"
        aria-labelledby="settings-title"
        aria-modal="true"
        data-testid="settings-panel"
      >
        <div className="settings-header">
          <h2 id="settings-title">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            data-testid="settings-close-button"
            aria-label="Close settings"
          >
            Close
          </button>
        </div>

        <section className="settings-section" id="settings-game">
          <h3>Game</h3>
          <label className="settings-row">
            <span>AI difficulty</span>
            <select
              data-testid="settings-ai-difficulty"
              value={state.aiDifficulty}
              onChange={(e) =>
                dispatch({
                  type: 'SetAIDifficulty',
                  difficulty: e.target.value as AIStrategyId,
                })
              }
            >
              {ALL_STRATEGY_IDS.map((id) => (
                <option
                  key={id}
                  value={id}
                  title={
                    id === 'expert-plus'
                      ? 'Looks ahead to your reply. Slow turns, very strong.'
                      : undefined
                  }
                >
                  {difficultyLabel(id)}
                </option>
              ))}
            </select>
          </label>
          <label className="settings-row">
            <span>Doubling cube</span>
            <input
              type="checkbox"
              data-testid="settings-cube-enabled"
              checked={state.settings.cubeEnabled}
              aria-describedby="cube-enabled-help"
              onChange={(e) =>
                dispatch({
                  type: 'SetSetting',
                  key: 'cubeEnabled',
                  value: e.target.checked,
                })
              }
            />
          </label>
          <p
            id="cube-enabled-help"
            className="settings-row-help"
            data-testid="settings-cube-enabled-help"
          >
            Optional: lets either player double the stakes mid-game. Increases match complexity.
          </p>
          <label className="settings-row">
            <span>Speed-play tap</span>
            <input
              type="checkbox"
              data-testid="settings-speed-play"
              checked={state.settings.speedPlayEnabled}
              aria-describedby="speed-play-help"
              onChange={(e) =>
                dispatch({
                  type: 'SetSetting',
                  key: 'speedPlayEnabled',
                  value: e.target.checked,
                })
              }
            />
          </label>
          <p
            id="speed-play-help"
            className="settings-row-help"
            data-testid="settings-speed-play-help"
          >
            Tap a point to play the highlighted die; tap the dice to swap which die is next. Undo
            from the menu.
          </p>
          <label className="settings-row">
            <span>Match length</span>
            <select
              data-testid="settings-match-length"
              value={state.match.target}
              disabled={matchTargetDisabled}
              aria-describedby={matchTargetDisabled ? 'match-length-help' : undefined}
              onChange={(e) => dispatch({ type: 'SetMatchTarget', target: Number(e.target.value) })}
            >
              {MATCH_LENGTH_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          {matchTargetDisabled ? (
            <p
              id="match-length-help"
              className="settings-row-help"
              data-testid="settings-match-length-help"
            >
              Match length is locked once a match is in progress. Start a new match to change it.
            </p>
          ) : null}
        </section>

        <section className="settings-section" id="settings-display">
          <h3>Display</h3>
          <label className="settings-row">
            <span>Theme</span>
            <select
              data-testid="settings-theme"
              value={state.settings.theme}
              onChange={(e) =>
                dispatch({
                  type: 'SetSetting',
                  key: 'theme',
                  value: e.target.value as Theme,
                })
              }
            >
              {ALL_THEME_IDS.map((id) => (
                <option key={id} value={id}>
                  {THEME_LABELS[id]}
                </option>
              ))}
            </select>
          </label>
          <label className="settings-row">
            <span>Show pip count</span>
            <input
              type="checkbox"
              data-testid="settings-pip-count"
              checked={state.settings.pipCountVisible}
              onChange={(e) =>
                dispatch({
                  type: 'SetSetting',
                  key: 'pipCountVisible',
                  value: e.target.checked,
                })
              }
            />
          </label>
          <label className="settings-row">
            <span>Show move log</span>
            <input
              type="checkbox"
              data-testid="settings-move-log"
              checked={state.settings.moveLogVisible}
              onChange={(e) =>
                dispatch({
                  type: 'SetSetting',
                  key: 'moveLogVisible',
                  value: e.target.checked,
                })
              }
            />
          </label>
          <label className="settings-row">
            <span>Sound effects</span>
            <input
              type="checkbox"
              data-testid="settings-sound"
              checked={state.settings.soundEnabled}
              aria-describedby="sound-help"
              onChange={(e) =>
                dispatch({
                  type: 'SetSetting',
                  key: 'soundEnabled',
                  value: e.target.checked,
                })
              }
            />
          </label>
          <p id="sound-help" className="settings-row-help" data-testid="settings-sound-help">
            Plays dice rolls, checker clicks, hits, and game-end fanfares.
          </p>
        </section>

        <section className="settings-section" id="settings-stats">
          <h3>Stats</h3>
          <ul className="settings-stats-list settings-stats-grid" data-testid="settings-stats-list">
            {ALL_STRATEGY_IDS.map((id) => {
              const s = state.stats[id];
              const hasGames = s.gamesPlayed > 0;
              const winRate = hasGames ? Math.round((100 * s.gamesWon) / s.gamesPlayed) : 0;
              return (
                <li key={id} className="settings-stats-row" data-testid={`settings-stats-${id}`}>
                  <span className="settings-stats-label">{difficultyLabel(id)}</span>
                  {hasGames ? (
                    <span className="settings-stats-cluster">
                      {s.gamesPlayed} games · {winRate}% wins · {s.pointsForHuman}-{s.pointsForAI}{' '}
                      points
                    </span>
                  ) : (
                    <span className="settings-stats-cluster settings-stats-empty">
                      No games yet
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            data-testid="settings-reset-stats"
            onClick={() => setResetDialogOpen(true)}
          >
            Reset Stats
          </button>
        </section>
        <p className="settings-version" data-testid="settings-version">
          Version {APP_VERSION}
        </p>
      </div>
      <ResetStatsDialog
        open={resetDialogOpen}
        onConfirm={() => {
          dispatch({ type: 'ResetStats' });
          setResetDialogOpen(false);
        }}
        onCancel={() => setResetDialogOpen(false)}
      />
    </div>
  );
}

function capitalise(s: string): string {
  return s.length === 0 ? s : s[0]!.toUpperCase() + s.slice(1);
}

function difficultyLabel(id: AIStrategyId): string {
  if (id === 'expert-plus') return 'Expert+';
  return capitalise(id);
}
