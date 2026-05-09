import { describe, it, expect } from 'vitest';
import { add } from '../../src/rules/smoke';
import { double } from '../../src/dice/smoke';

describe('integration smoke: rules + dice composed', () => {
  it('double(add(a, b)) composes correctly', () => {
    expect(double(add(2, 3))).toBe(10);
  });
});
