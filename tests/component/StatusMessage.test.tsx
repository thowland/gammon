import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StatusMessage } from '../../src/ui/StatusMessage';

describe('StatusMessage', () => {
  it('renders the supplied text with the chosen kind', () => {
    render(<StatusMessage text="You danced." kind="warn" />);
    const el = screen.getByTestId('status-message');
    expect(el.textContent).toBe('You danced.');
    expect(el.getAttribute('data-kind')).toBe('warn');
    expect(el.getAttribute('data-empty')).toBe('false');
    expect(el.getAttribute('role')).toBe('status');
    expect(el.getAttribute('aria-live')).toBe('polite');
  });

  it('reserves layout space when text is null but marks data-empty', () => {
    render(<StatusMessage text={null} />);
    const el = screen.getByTestId('status-message');
    expect(el.textContent).toBe('');
    expect(el.getAttribute('data-empty')).toBe('true');
    expect(el.getAttribute('data-kind')).toBe('info');
  });
});
