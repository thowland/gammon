import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Cube } from '../../src/ui/Cube';

function renderCube(props: Parameters<typeof Cube>[0]) {
  return render(
    <svg>
      <Cube {...props} />
    </svg>
  );
}

describe('Cube glyph (ADR-0020)', () => {
  it('renders the cube value as text', () => {
    renderCube({ value: 4, owner: 'center', pending: false });
    const cube = screen.getByTestId('cube');
    expect(cube.getAttribute('data-cube-value')).toBe('4');
    expect(cube.textContent).toContain('4');
  });

  it('records owner and pending state via data attributes', () => {
    renderCube({ value: 2, owner: 'white', pending: true });
    const cube = screen.getByTestId('cube');
    expect(cube.getAttribute('data-cube-owner')).toBe('white');
    expect(cube.getAttribute('data-cube-pending')).toBe('true');
  });

  it('positions on the black side when owned by black', () => {
    renderCube({ value: 8, owner: 'black', pending: false });
    expect(screen.getByTestId('cube').getAttribute('data-cube-owner')).toBe('black');
  });
});
