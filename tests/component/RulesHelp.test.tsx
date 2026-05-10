import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RulesHelp } from '../../src/ui/RulesHelp';

describe('RulesHelp', () => {
  it('renders nothing when closed', () => {
    render(<RulesHelp open={false} onClose={() => {}} />);
    expect(screen.queryByTestId('rules-help')).toBeNull();
  });

  it('renders dialog with content when open', () => {
    render(<RulesHelp open onClose={() => {}} />);
    expect(screen.getByTestId('rules-help')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /backgammon rules/i })).toBeInTheDocument();
    // Should mention bearing off but NOT the doubling cube (Phase 2).
    expect(screen.getByRole('heading', { name: /bearing off/i })).toBeInTheDocument();
    expect(screen.queryByText(/doubling cube/i)).toBeNull();
  });

  it('Close button invokes onClose', () => {
    const onClose = vi.fn();
    render(<RulesHelp open onClose={onClose} />);
    fireEvent.click(screen.getByTestId('rules-help-close-button'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('backdrop click invokes onClose', () => {
    const onClose = vi.fn();
    render(<RulesHelp open onClose={onClose} />);
    fireEvent.click(screen.getByTestId('rules-help-backdrop'));
    expect(onClose).toHaveBeenCalled();
  });

  it('Escape key invokes onClose', () => {
    const onClose = vi.fn();
    render(<RulesHelp open onClose={onClose} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});
