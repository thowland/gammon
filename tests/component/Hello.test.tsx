import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Hello } from '../../src/ui/Hello';

describe('component smoke: <Hello />', () => {
  it('renders a greeting with the provided name', () => {
    render(<Hello name="Gammon" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Hello, Gammon');
  });
});
