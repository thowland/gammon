import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AboutDialog } from '../../src/ui/AboutDialog';
import { APP_VERSION } from '../../src/version';

describe('AboutDialog', () => {
  it('does not render when open=false', () => {
    render(<AboutDialog open={false} onClose={() => {}} />);
    expect(screen.queryByTestId('about-dialog')).toBeNull();
  });

  it('renders credits, version, and dynamic copyright year when open', () => {
    render(<AboutDialog open={true} onClose={() => {}} />);
    const dialog = screen.getByTestId('about-dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    const credits = screen.getByTestId('about-credits').textContent ?? '';
    expect(credits).toContain('Tim Howland');
    expect(credits).toContain('Anthropic Claude');

    expect(screen.getByTestId('about-version').textContent).toBe(APP_VERSION);

    // The displayed copyright year is the current year — assert
    // dynamically so the test doesn't decay over time.
    const expectedYear = String(new Date().getFullYear());
    expect(screen.getByTestId('about-copyright').textContent).toContain(expectedYear);

    expect(screen.getByTestId('about-description').textContent?.length ?? 0).toBeGreaterThan(40);
  });

  it('Close button fires onClose', () => {
    const onClose = vi.fn();
    render(<AboutDialog open={true} onClose={onClose} />);
    fireEvent.click(screen.getByTestId('about-close-button'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Escape closes the dialog', () => {
    const onClose = vi.fn();
    render(<AboutDialog open={true} onClose={onClose} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('clicking the backdrop fires onClose', () => {
    const onClose = vi.fn();
    render(<AboutDialog open={true} onClose={onClose} />);
    const backdrop = screen.getByTestId('about-dialog-backdrop');
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('clicking inside the dialog does not close it', () => {
    const onClose = vi.fn();
    render(<AboutDialog open={true} onClose={onClose} />);
    fireEvent.click(screen.getByTestId('about-dialog'));
    expect(onClose).not.toHaveBeenCalled();
  });
});
