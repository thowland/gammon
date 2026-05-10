import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ResignDialog } from '../../src/ui/ResignDialog';

describe('ResignDialog', () => {
  it('renders nothing when closed', () => {
    render(<ResignDialog open={false} onConfirm={() => {}} onCancel={() => {}} />);
    expect(screen.queryByTestId('resign-dialog')).toBeNull();
  });

  it('renders the dialog when open', () => {
    render(<ResignDialog open onConfirm={() => {}} onCancel={() => {}} />);
    expect(screen.getByTestId('resign-dialog')).toBeInTheDocument();
    expect(screen.getByText(/Are you sure you want to resign/i)).toBeInTheDocument();
  });

  it('Resign button invokes onConfirm', () => {
    const onConfirm = vi.fn();
    render(<ResignDialog open onConfirm={onConfirm} onCancel={() => {}} />);
    fireEvent.click(screen.getByTestId('resign-confirm-button'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('Cancel button invokes onCancel', () => {
    const onCancel = vi.fn();
    render(<ResignDialog open onConfirm={() => {}} onCancel={onCancel} />);
    fireEvent.click(screen.getByTestId('resign-cancel-button'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('backdrop click invokes onCancel', () => {
    const onCancel = vi.fn();
    render(<ResignDialog open onConfirm={() => {}} onCancel={onCancel} />);
    fireEvent.click(screen.getByTestId('resign-dialog-backdrop'));
    expect(onCancel).toHaveBeenCalled();
  });

  it('Escape key invokes onCancel', () => {
    const onCancel = vi.fn();
    render(<ResignDialog open onConfirm={() => {}} onCancel={onCancel} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalled();
  });
});
