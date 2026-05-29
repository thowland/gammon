/**
 * Dark mode theme — ADR-0023.
 *
 * Soft, low-saturation dark UI. Distinct from both the traditional
 * (warm, brown wood) and high-contrast (pure black, maximum contrast)
 * themes — closer to a modern "system dark" look you'd see in a
 * native app. Charcoal frame, slate-blue accents, muted gold
 * selection. Designed for evening play without eye strain.
 */

import type { ThemeColors } from './traditional';

export const darkColors: ThemeColors = {
  background: {
    start: '#1a1d23',
    end: '#0c0e12',
  },
  frame: {
    // Charcoal rails — three steps from medium-dark to near-black so
    // the wood-grain gradient still reads.
    light: '#2e323a',
    mid: '#22262e',
    dark: '#16191f',
  },
  surface: {
    // Inner playing field — soft dark grey with a slight blue cast.
    light: '#3a3f4a',
    dark: '#272b34',
  },
  point: {
    // Light triangles — muted slate, not bright.
    lightTop: '#5a6172',
    lightBottom: '#454b5b',
    // Dark triangles — deep blue-grey.
    darkTop: '#2a2f3a',
    darkBottom: '#16191f',
    // Cool grey for the labels — legible without blazing.
    numberLabel: '#a3acba',
  },
  bar: {
    // Bar slightly darker than the frame surrounding it.
    start: '#22262e',
    mid: '#16191f',
    end: '#0c0e12',
  },
  checker: {
    // White checkers — soft off-white with a cool shadow.
    white: {
      highlight: '#e8ecf2',
      mid: '#cfd5df',
      shadow: '#7e8595',
      rim: '#3a3f4a',
      label: '#16191f',
    },
    // Black checkers — very dark with a faint warm highlight so
    // the disc curvature reads.
    black: {
      highlight: '#3a3f4a',
      mid: '#22262e',
      shadow: '#0a0c10',
      rim: '#000000',
      label: '#cfd5df',
    },
  },
  offTray: {
    start: '#22262e',
    end: '#16191f',
    inner: '#0c0e12',
  },
  accent: {
    // Muted gold for selection — warmer than the cool slate, but
    // dimmed so it doesn't dominate.
    selection: '#d4b85a',
    // Muted sage-green for legal targets.
    legalTarget: '#7fb069',
    // Side-of-board turn glows — dim greens / dim rose. The dim
    // saturation matches the rest of the theme.
    turnGlowHuman: '#7fc488',
    turnGlowAi: '#c88888',
  },
  dialog: {
    bgStart: '#2e323a',
    bgEnd: '#16191f',
    text: '#cfd5df',
  },
  dice: {
    // White die — soft white body, dark pips.
    white: {
      start: '#e8ecf2',
      end: '#cfd5df',
      pip: '#16191f',
      border: '#22262e',
    },
    // Black die — charcoal body, off-white pips.
    black: {
      start: '#3a3f4a',
      end: '#22262e',
      pip: '#cfd5df',
      border: '#000000',
    },
  },
};
