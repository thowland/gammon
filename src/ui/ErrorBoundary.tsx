/**
 * Top-level React error boundary.
 *
 * A render-time (or lifecycle) exception anywhere in the tree would
 * otherwise unmount the whole app and leave the user staring at a blank
 * page with no way out. This boundary catches that case and shows a
 * recoverable fallback with two escape hatches:
 *
 *   - **Reload** — re-mount the app from the persisted save. Enough when
 *     the crash was transient.
 *   - **Reset saved game** — clear the `localStorage` save first, then
 *     reload. This is the important one: the most likely way to get a
 *     *reproducible* crash-on-load is a persisted blob that passes the
 *     shape gate in `persistence.ts` but violates a deeper invariant the
 *     reducer or a component relies on. Without a way to clear it, the
 *     app would crash on every subsequent load. See ADR-0028.
 *
 * Styling is intentionally self-contained (inline) and theme-agnostic so
 * the fallback renders correctly even if the crash is in the styling /
 * theming layer itself.
 *
 * Error boundaries must be class components — there is no hook equivalent
 * for `getDerivedStateFromError` / `componentDidCatch`.
 */

import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  readonly children: ReactNode;
  /**
   * Clear any persisted save. Injected (rather than importing
   * `persistence` directly) so this component stays decoupled from the
   * storage wiring and is trivial to exercise in tests. When omitted,
   * the "Reset saved game" affordance is hidden.
   */
  readonly onResetSave?: () => void;
}

interface ErrorBoundaryState {
  readonly error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Surface the failure in the console for diagnostics. There is no
    // remote logging backend (this is a static, no-backend SPA), so the
    // console is the only sink available.
    console.error('[gammon] Unhandled error caught by ErrorBoundary:', error, info);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleResetSave = (): void => {
    try {
      this.props.onResetSave?.();
    } catch (e) {
      console.error('[gammon] Failed to clear saved game during reset:', e);
    }
    window.location.reload();
  };

  override render(): ReactNode {
    const { error } = this.state;
    if (error === null) return this.props.children;

    return (
      <div role="alert" style={STYLES.overlay}>
        <div style={STYLES.card}>
          <h1 style={STYLES.heading}>Something went wrong</h1>
          <p style={STYLES.body}>
            Gammon hit an unexpected error and couldn&rsquo;t continue. Reloading usually fixes it.
            If the problem keeps happening on load, resetting the saved game clears whatever state
            is triggering it (you&rsquo;ll lose the current match).
          </p>
          <div style={STYLES.actions}>
            <button type="button" style={STYLES.primaryButton} onClick={this.handleReload}>
              Reload
            </button>
            {this.props.onResetSave && (
              <button type="button" style={STYLES.secondaryButton} onClick={this.handleResetSave}>
                Reset saved game &amp; reload
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}

/**
 * Inline, theme-independent styles. Deliberately avoids CSS variables /
 * classes so the fallback survives a failure in the theming layer.
 */
const STYLES: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed',
    inset: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '24px',
    background: '#1c1a17',
    color: '#f3efe7',
    fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
    zIndex: 9999,
  },
  card: {
    maxWidth: '32rem',
    width: '100%',
    background: '#2a2723',
    border: '1px solid #453f38',
    borderRadius: '12px',
    padding: '28px',
    boxShadow: '0 10px 40px rgba(0, 0, 0, 0.45)',
  },
  heading: {
    margin: '0 0 12px',
    fontSize: '1.375rem',
    fontWeight: 700,
  },
  body: {
    margin: '0 0 20px',
    lineHeight: 1.5,
    fontSize: '0.975rem',
    color: '#d6cfc3',
  },
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '12px',
  },
  primaryButton: {
    minHeight: '44px',
    padding: '0 20px',
    borderRadius: '8px',
    border: 'none',
    background: '#c8964b',
    color: '#1c1a17',
    fontWeight: 600,
    fontSize: '0.95rem',
    cursor: 'pointer',
  },
  secondaryButton: {
    minHeight: '44px',
    padding: '0 20px',
    borderRadius: '8px',
    border: '1px solid #6b6258',
    background: 'transparent',
    color: '#f3efe7',
    fontWeight: 600,
    fontSize: '0.95rem',
    cursor: 'pointer',
  },
};
