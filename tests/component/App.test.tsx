import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from '../../src/App';

describe('component smoke: <App />', () => {
  it('renders the landing page heading and tagline', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Hello, Gammon');
    expect(screen.getByText(/sprint 1 scaffold/i)).toBeInTheDocument();
  });
});
