import { describe, it, expect } from 'vitest';
import { add } from '../../src/rules/smoke';

describe('unit smoke: src/rules/smoke', () => {
  it('add returns the sum of two numbers', () => {
    expect(add(2, 3)).toBe(5);
  });
});
