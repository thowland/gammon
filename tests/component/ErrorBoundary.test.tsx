import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { ErrorBoundary } from '../../src/ui/ErrorBoundary';

/** A component that throws on render, to trip the boundary. */
function Boom(): ReactElement {
  throw new Error('kaboom');
}

describe('ErrorBoundary', () => {
  // componentDidCatch logs to console.error; silence it so the failing
  // render doesn't spam the test output.
  let errorSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    errorSpy.mockRestore();
    vi.restoreAllMocks();
  });

  it('renders children when nothing throws', () => {
    render(
      <ErrorBoundary>
        <p>all good</p>
      </ErrorBoundary>
    );
    expect(screen.getByText('all good')).toBeTruthy();
  });

  it('shows the recoverable fallback when a child throws', () => {
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>
    );
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(screen.getByRole('button', { name: /reload/i })).toBeTruthy();
  });

  it('hides the reset affordance when no onResetSave is provided', () => {
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>
    );
    expect(screen.queryByRole('button', { name: /reset saved game/i })).toBeNull();
  });

  it('calls onResetSave when the reset button is clicked', async () => {
    const onResetSave = vi.fn();
    // jsdom's location.reload is not implemented; stub it so the click
    // handler doesn't throw.
    const reload = vi.fn();
    Object.defineProperty(window, 'location', {
      value: { ...window.location, reload },
      writable: true,
    });

    render(
      <ErrorBoundary onResetSave={onResetSave}>
        <Boom />
      </ErrorBoundary>
    );

    await userEvent.click(screen.getByRole('button', { name: /reset saved game/i }));
    expect(onResetSave).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
