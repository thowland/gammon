import { describe, expect, it } from 'vitest';
import { useRef, type ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { useFocusTrap } from '../../src/ui/useFocusTrap';

/**
 * Sprint 10 — focus-trap utility component test.
 *
 * The trap is small enough that we exercise it directly through a
 * minimal harness: a div containing two buttons, with the trap
 * activated. Verify:
 *
 *   1. On activation, focus moves to the first focusable child.
 *   2. Tab from the last child wraps to the first.
 *   3. Shift-Tab from the first child wraps to the last.
 *   4. Deactivating restores focus to the previously-focused element.
 */

interface HarnessProps {
  active: boolean;
  outsideId?: string;
}

function Harness({ active, outsideId = 'outside' }: HarnessProps): ReactElement {
  const containerRef = useRef<HTMLDivElement>(null);
  useFocusTrap(containerRef, active);
  return (
    <div>
      <button data-testid={outsideId}>Outside</button>
      <div ref={containerRef} data-testid="container">
        <button data-testid="first">First</button>
        <button data-testid="middle">Middle</button>
        <button data-testid="last">Last</button>
      </div>
    </div>
  );
}

describe('useFocusTrap', () => {
  it('moves focus to the first focusable child when activated', () => {
    render(<Harness active={true} />);
    expect(document.activeElement).toBe(screen.getByTestId('first'));
  });

  it('does not move focus when not active', () => {
    const { rerender } = render(<Harness active={false} />);
    // Focus the outside button first.
    screen.getByTestId('outside').focus();
    expect(document.activeElement).toBe(screen.getByTestId('outside'));
    // Re-render with the trap still off — focus should stay outside.
    rerender(<Harness active={false} />);
    expect(document.activeElement).toBe(screen.getByTestId('outside'));
  });

  it('Tab from the last focusable child wraps to the first', () => {
    render(<Harness active={true} />);
    const last = screen.getByTestId('last');
    last.focus();
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByTestId('first'));
  });

  it('Shift-Tab from the first focusable child wraps to the last', () => {
    render(<Harness active={true} />);
    const first = screen.getByTestId('first');
    first.focus();
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(screen.getByTestId('last'));
  });

  it('restores focus to the previously-focused element on deactivation', () => {
    const { rerender } = render(<Harness active={false} />);
    const outside = screen.getByTestId('outside');
    outside.focus();
    expect(document.activeElement).toBe(outside);
    // Activate -> first inside takes focus.
    rerender(<Harness active={true} />);
    expect(document.activeElement).toBe(screen.getByTestId('first'));
    // Deactivate -> focus restored to the outside button.
    rerender(<Harness active={false} />);
    expect(document.activeElement).toBe(outside);
  });
});
