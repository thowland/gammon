import { useEffect, type RefObject } from 'react';

/**
 * Selector matching elements considered focusable for the purposes of a
 * modal focus trap. Mirrors the rough WAI-ARIA "interactive elements"
 * list — buttons, links with hrefs, inputs that aren't disabled, and
 * anything authored with an explicit non-negative `tabIndex`.
 */
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Trap focus inside `containerRef` while `active` is true.
 *
 * Sprint 10 (PRD §3.9). The trap implements the small subset of focus
 * management needed for the four modals shipped in Phase 1 (Settings,
 * Rules Help, Resign confirm, Game Over panel):
 *
 *   - On activation, move focus to the first focusable element inside
 *     the container (typically the dialog's primary action).
 *   - Intercept Tab / Shift-Tab at the document level and bounce focus
 *     between first / last focusable elements so it never escapes the
 *     dialog.
 *   - On deactivation, restore focus to whatever element was focused
 *     before the modal opened (so closing a dialog returns the user
 *     to the button that opened it).
 *
 * The Esc-to-close behaviour lives in each individual modal — the trap
 * is purely focus management. ADR-0012.
 */
export function useFocusTrap(containerRef: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;
    const previouslyFocused = (document.activeElement as HTMLElement | null) ?? null;

    const focusable = (): HTMLElement[] => {
      return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => !el.hasAttribute('disabled') && el.tabIndex !== -1
      );
    };

    // Move focus inside on activation.
    const initial = focusable();
    if (initial.length > 0 && !container.contains(document.activeElement)) {
      initial[0]!.focus();
    } else if (initial.length === 0) {
      // No focusable child — focus the container itself so Esc still works.
      container.tabIndex = -1;
      container.focus();
    }

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Tab') return;
      const items = focusable();
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const activeEl = document.activeElement as HTMLElement | null;
      if (e.shiftKey) {
        if (activeEl === first || !container.contains(activeEl)) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (activeEl === last || !container.contains(activeEl)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      // Restore focus to the element that opened the dialog.
      if (previouslyFocused && document.contains(previouslyFocused)) {
        try {
          previouslyFocused.focus();
        } catch {
          // ignore — element may not support focus()
        }
      }
    };
  }, [containerRef, active]);
}
