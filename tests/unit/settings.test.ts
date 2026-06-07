import { describe, expect, it } from 'vitest';
import { defaultSettings, isSettings } from '../../src/state/settings';

describe('settings: defaults', () => {
  it('pip count is visible by default', () => {
    expect(defaultSettings().pipCountVisible).toBe(true);
  });

  it('move log is visible by default', () => {
    expect(defaultSettings().moveLogVisible).toBe(true);
  });

  it('sound is off by default (Phase 1)', () => {
    expect(defaultSettings().soundEnabled).toBe(false);
  });

  it('speed-play is on by default (ADR-0026)', () => {
    expect(defaultSettings().speedPlayEnabled).toBe(true);
  });

  it("theme defaults to 'traditional'", () => {
    expect(defaultSettings().theme).toBe('traditional');
  });
});

describe('settings: isSettings shape gate', () => {
  it('accepts the defaults', () => {
    expect(isSettings(defaultSettings())).toBe(true);
  });

  it('rejects null / non-object', () => {
    expect(isSettings(null)).toBe(false);
    expect(isSettings(undefined)).toBe(false);
    expect(isSettings(42)).toBe(false);
  });

  it('rejects unknown theme', () => {
    expect(isSettings({ ...defaultSettings(), theme: 'wood' })).toBe(false);
  });

  it('rejects missing keys', () => {
    expect(isSettings({ pipCountVisible: true })).toBe(false);
  });
});
