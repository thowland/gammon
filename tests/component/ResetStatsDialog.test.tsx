import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ResetStatsDialog } from '../../src/ui/ResetStatsDialog';

describe('ResetStatsDialog', () => {
  it('renders nothing when closed', () => {
    render(<ResetStatsDialog open={false} onConfirm={() => {}} onCancel={() => {}} />);
    expect(screen.queryByTestId('reset-stats-dialog')).toBeNull();
  });

  it('renders the dialog when open', () => {
    render(<ResetStatsDialog open onConfirm={() => {}} onCancel={() => {}} />);
    expect(screen.getByTestId('reset-stats-dialog')).toBeInTheDocument();
    expect(screen.getByText(/Reset all stats\?/i)).toBeInTheDocument();
  });

  it('Reset Stats confirm button invokes onConfirm', () => {
    const onConfirm = vi.fn();
    render(<ResetStatsDialog open onConfirm={onConfirm} onCancel={() => {}} />);
    fireEvent.click(screen.getByTestId('reset-stats-confirm-button'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('Cancel button invokes onCancel', () => {
    const onCancel = vi.fn();
    render(<ResetStatsDialog open onConfirm={() => {}} onCancel={onCancel} />);
    fireEvent.click(screen.getByTestId('reset-stats-cancel-button'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('backdrop click invokes onCancel', () => {
    const onCancel = vi.fn();
    render(<ResetStatsDialog open onConfirm={() => {}} onCancel={onCancel} />);
    fireEvent.click(screen.getByTestId('reset-stats-dialog-backdrop'));
    expect(onCancel).toHaveBeenCalled();
  });

  it('Escape key invokes onCancel', () => {
    const onCancel = vi.fn();
    render(<ResetStatsDialog open onConfirm={() => {}} onCancel={onCancel} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalled();
  });
});
