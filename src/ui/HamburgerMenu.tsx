import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { useGameDispatch, useGameState } from './GameProvider';
import { useFocusTrap } from './useFocusTrap';
import { PipCount } from './PipCount';
import { Scoreboard } from './Scoreboard';

export interface HamburgerMenuProps {
  /** Called when the user picks "Settings". */
  readonly onOpenSettings: () => void;
  /**
   * Called when the user picks "Stats". The implementation deep-links
   * into the Settings modal scrolled to the Stats section (per the
   * resolved Q1 from the UXD spec). The handler typically calls the
   * same opener as `onOpenSettings` but with a section hint.
   */
  readonly onOpenStats: () => void;
  /** Called when the user picks "Rules help". */
  readonly onOpenHelp: () => void;
  /** Called when the user picks "Move log" — ADR-0016. */
  readonly onOpenMoveLog: () => void;
  /** Called when the user picks "Resign". */
  readonly onResign: () => void;
  /** Show Moves toggle state. */
  readonly showMoves: boolean;
  /** Toggle Show Moves on/off. */
  readonly onToggleShowMoves: () => void;
}

/**
 * HamburgerMenu — Sprint 11 fit-and-finish (ADR-0014).
 *
 * The single entry point for rarely-used actions: Undo, Reset turn,
 * Show Moves, Resign, New match, Settings, Rules help, Stats.
 *
 * Behaviour (UXD §D.1):
 *   - Click / Enter / Space on the icon toggles open/closed.
 *   - Escape (anywhere while open) closes and returns focus to the icon.
 *   - Click outside the panel closes the menu.
 *   - One-shot action items (Undo, Reset, Resign trigger, New match,
 *     Settings, Help, Stats) close the menu after dispatching.
 *   - The toggle item (Show Moves) keeps the menu OPEN so the user
 *     sees the toggle state change.
 *
 * Group dividers (no labels — per the resolved Q4):
 *     TURN   : Undo last die · Reset turn · Show Moves
 *     GAME   : Resign · New match
 *     META   : Settings · Rules help · Stats
 *
 * "New match" mid-match shows a confirm dialog; after match-over
 * dispatches `NewGame` directly (per the resolved Q3).
 *
 * Accessibility:
 *   - role="menu" on the panel; role="menuitem" / "menuitemcheckbox"
 *     on items.
 *   - useFocusTrap traps Tab cycling inside the panel while open.
 *   - ArrowUp/ArrowDown also cycle the focus.
 *
 * Anchor: top-right of the right column (per the resolved Q5).
 */
export function HamburgerMenu({
  onOpenSettings,
  onOpenStats,
  onOpenHelp,
  onOpenMoveLog,
  onResign,
  showMoves,
  onToggleShowMoves,
}: HamburgerMenuProps): ReactElement {
  const state = useGameState();
  const dispatch = useGameDispatch();

  const [open, setOpen] = useState(false);
  const [confirmingNewMatch, setConfirmingNewMatch] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const isHumanTurn = state.sideToMove === state.humanSide;
  const gameOver = state.gameResult !== null;
  const matchOver =
    state.match.score.white >= state.match.target || state.match.score.black >= state.match.target;
  const inTurn = state.turnSnapshots.length >= 2;
  const diceRolled = state.dice !== null;

  const undoEnabled = inTurn && isHumanTurn && !gameOver;
  const resetEnabled = inTurn && isHumanTurn && !gameOver;
  const showMovesEnabled = diceRolled && isHumanTurn && !gameOver;
  const resignEnabled = !gameOver;

  const closeAndReturnFocus = useCallback((): void => {
    setOpen(false);
    // Return focus to the trigger after close (matches the existing
    // useFocusTrap restore-focus behaviour for modals).
    setTimeout(() => triggerRef.current?.focus(), 0);
  }, []);

  // Close on outside click. The focus trap from useFocusTrap already
  // bounces Tab; this handles pointer dismissal.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent): void => {
      const target = e.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  // Close on Escape.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent | globalThis.KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeAndReturnFocus();
      }
    };
    document.addEventListener('keydown', onKey as EventListener);
    return () => document.removeEventListener('keydown', onKey as EventListener);
  }, [open, closeAndReturnFocus]);

  useFocusTrap(panelRef, open);

  // ArrowUp/ArrowDown cycling between menu items (UXD §D.6).
  const onMenuKeyDown = useCallback((e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
    const items = panelRef.current?.querySelectorAll<HTMLElement>(
      '[role="menuitem"], [role="menuitemcheckbox"]'
    );
    if (!items || items.length === 0) return;
    e.preventDefault();
    const list = Array.from(items);
    const currentIdx = list.indexOf(document.activeElement as HTMLElement);
    let next: HTMLElement;
    if (e.key === 'Home') next = list[0]!;
    else if (e.key === 'End') next = list[list.length - 1]!;
    else if (e.key === 'ArrowDown') {
      next = list[(currentIdx + 1) % list.length] ?? list[0]!;
    } else {
      next = list[(currentIdx - 1 + list.length) % list.length] ?? list[0]!;
    }
    next.focus();
  }, []);

  const handleUndo = useCallback((): void => {
    dispatch({ type: 'UndoMove' });
    closeAndReturnFocus();
  }, [dispatch, closeAndReturnFocus]);

  const handleReset = useCallback((): void => {
    dispatch({ type: 'ResetTurn' });
    closeAndReturnFocus();
  }, [dispatch, closeAndReturnFocus]);

  const handleToggleShow = useCallback((): void => {
    onToggleShowMoves();
    // Toggle items keep the menu open — UXD §D.1.
  }, [onToggleShowMoves]);

  const handleResign = useCallback((): void => {
    onResign();
    closeAndReturnFocus();
  }, [onResign, closeAndReturnFocus]);

  // "New match" dispatcher with mid-match confirm (resolved Q3).
  const handleNewMatchClick = useCallback((): void => {
    if (matchOver) {
      // Match is over; just dispatch NewGame (which is the smart "fresh
      // match if match-over" reducer branch).
      dispatch({ type: 'NewGame' });
      closeAndReturnFocus();
      return;
    }
    // Mid-match — confirm before resetting the running score.
    setConfirmingNewMatch(true);
  }, [matchOver, dispatch, closeAndReturnFocus]);

  const confirmNewMatch = useCallback((): void => {
    dispatch({ type: 'NewMatch' });
    setConfirmingNewMatch(false);
    closeAndReturnFocus();
  }, [dispatch, closeAndReturnFocus]);

  const cancelNewMatch = useCallback((): void => {
    setConfirmingNewMatch(false);
  }, []);

  const handleOpenSettings = useCallback((): void => {
    onOpenSettings();
    closeAndReturnFocus();
  }, [onOpenSettings, closeAndReturnFocus]);

  const handleOpenStats = useCallback((): void => {
    onOpenStats();
    closeAndReturnFocus();
  }, [onOpenStats, closeAndReturnFocus]);

  const handleOpenHelp = useCallback((): void => {
    onOpenHelp();
    closeAndReturnFocus();
  }, [onOpenHelp, closeAndReturnFocus]);

  const handleOpenMoveLog = useCallback((): void => {
    onOpenMoveLog();
    closeAndReturnFocus();
  }, [onOpenMoveLog, closeAndReturnFocus]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="gammon-hamburger-button"
        data-testid="hamburger-button"
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
      >
        <svg
          className="gammon-hamburger-icon"
          width={24}
          height={24}
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <rect x="3" y="5" width="18" height="2" rx="1" />
          <rect x="3" y="11" width="18" height="2" rx="1" />
          <rect x="3" y="17" width="18" height="2" rx="1" />
        </svg>
      </button>
      {open ? (
        <div
          ref={panelRef}
          id={menuId}
          className="gammon-menu"
          role="menu"
          aria-label="Application menu"
          data-testid="hamburger-menu"
          tabIndex={-1}
          onKeyDown={onMenuKeyDown}
        >
          {/* Phone-landscape (height ≤ 500 px) hides the header
              Scoreboard + PipCount; we surface them here instead so
              the player can still see the match score and pip counts.
              On larger screens the wrapper hides itself via CSS (the
              divider too) so the menu stays focused on actions.
              ADR-0018. */}
          <div className="gammon-menu-info" data-testid="hamburger-menu-info">
            <Scoreboard />
            <PipCount />
            <div className="gammon-menu-divider" role="separator" aria-hidden="true" />
          </div>
          <MenuGroup>
            <MenuItem testid="undo-button" disabled={!undoEnabled} onSelect={handleUndo}>
              Undo last die
            </MenuItem>
            <MenuItem testid="reset-turn-button" disabled={!resetEnabled} onSelect={handleReset}>
              Reset turn
            </MenuItem>
            <MenuItem
              testid="show-moves-button"
              role="menuitemcheckbox"
              checked={showMoves}
              pressed={showMoves}
              disabled={!showMovesEnabled}
              onSelect={handleToggleShow}
            >
              {showMoves ? 'Hide Moves' : 'Show Moves'}
            </MenuItem>
          </MenuGroup>
          <MenuDivider />
          <MenuGroup>
            <MenuItem testid="resign-button" disabled={!resignEnabled} onSelect={handleResign}>
              Resign
            </MenuItem>
            <MenuItem testid="new-game-button" onSelect={handleNewMatchClick}>
              New match
            </MenuItem>
          </MenuGroup>
          <MenuDivider />
          <MenuGroup>
            <MenuItem testid="move-log-button" onSelect={handleOpenMoveLog}>
              Move log
            </MenuItem>
            <MenuItem testid="settings-button" onSelect={handleOpenSettings}>
              Settings
            </MenuItem>
            <MenuItem testid="help-button" onSelect={handleOpenHelp}>
              Rules help
            </MenuItem>
            <MenuItem testid="stats-button" onSelect={handleOpenStats}>
              Stats
            </MenuItem>
          </MenuGroup>
        </div>
      ) : null}
      {confirmingNewMatch ? (
        <NewMatchConfirmDialog onConfirm={confirmNewMatch} onCancel={cancelNewMatch} />
      ) : null}
    </>
  );
}

interface MenuItemProps {
  readonly children: ReactNode;
  readonly testid: string;
  readonly disabled?: boolean;
  readonly onSelect: () => void;
  /** Defaults to "menuitem". Use "menuitemcheckbox" for toggles. */
  readonly role?: 'menuitem' | 'menuitemcheckbox';
  /** For menuitemcheckbox: aria-checked. */
  readonly checked?: boolean;
  /** For toggles: aria-pressed (mirrors `checked` for the styling). */
  readonly pressed?: boolean;
}

function MenuItem({
  children,
  testid,
  disabled = false,
  onSelect,
  role = 'menuitem',
  checked,
  pressed,
}: MenuItemProps): ReactElement {
  return (
    <button
      type="button"
      role={role}
      data-testid={testid}
      className="gammon-menu-item"
      aria-disabled={disabled}
      disabled={disabled}
      aria-checked={role === 'menuitemcheckbox' ? checked : undefined}
      aria-pressed={pressed}
      onClick={(e) => {
        if (disabled) {
          e.preventDefault();
          return;
        }
        onSelect();
      }}
    >
      {children}
    </button>
  );
}

function MenuGroup({ children }: { readonly children: ReactNode }): ReactElement {
  return <div role="group">{children}</div>;
}

function MenuDivider(): ReactElement {
  return <div role="separator" className="gammon-menu-divider" aria-hidden="true" />;
}

interface NewMatchConfirmProps {
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

function NewMatchConfirmDialog({ onConfirm, onCancel }: NewMatchConfirmProps): ReactElement {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, true);
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events,jsx-a11y/no-static-element-interactions -- backdrop dismissal is supplementary; keyboard users dismiss via Escape (handled above) or the Cancel button.
    <div
      className="resign-dialog-backdrop"
      data-testid="new-match-confirm-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        className="resign-dialog"
        role="dialog"
        aria-label="Confirm new match"
        aria-modal="true"
        data-testid="new-match-confirm"
      >
        <p>Start a new match? Current score will be reset.</p>
        <div className="resign-dialog-actions">
          <button type="button" data-testid="new-match-confirm-button" onClick={onConfirm}>
            New match
          </button>
          <button type="button" data-testid="new-match-cancel-button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
