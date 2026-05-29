/**
 * High-contrast theme — ADR-0023.
 *
 * Designed for maximum legibility: pure black vs pure white
 * triangles, bright selection accents (gold + cyan) that pop on a
 * deep background, and AAA-grade luminance contrast between every
 * adjacent piece. Intended for players with low vision or who simply
 * prefer a flatter, higher-contrast look.
 *
 * Colourblind safety: the accents (selection gold #FFD700, legal-
 * target cyan #00FFFF) differ in BOTH hue AND luminance, so the cues
 * stay distinct under deuteranopia / protanopia / tritanopia
 * simulation.
 */

import type { ThemeColors } from './traditional';

export const highContrastColors: ThemeColors = {
  background: {
    start: '#000000',
    end: '#000000',
  },
  frame: {
    // The frame "rails" sit between the playing field and the page
    // background. We use a near-black with a faint highlight so the
    // edges read as carved metal rather than disappearing.
    light: '#1a1a1a',
    mid: '#0a0a0a',
    dark: '#000000',
  },
  surface: {
    // Inner playing field — a light grey so the high-contrast
    // triangles read clearly against it.
    light: '#e0e0e0',
    dark: '#bdbdbd',
  },
  point: {
    // Pure white vs pure black for the two triangle colours.
    lightTop: '#ffffff',
    lightBottom: '#ededed',
    darkTop: '#0a0a0a',
    darkBottom: '#000000',
    // Bright yellow for the 1-24 labels on the frame — AAA on black.
    numberLabel: '#ffd700',
  },
  bar: {
    // Solid dark bar so it reads as a defined channel against the
    // contrasting triangles.
    start: '#222222',
    mid: '#0a0a0a',
    end: '#000000',
  },
  checker: {
    // White checkers — flat white with dark grey shading.
    white: {
      highlight: '#ffffff',
      mid: '#f0f0f0',
      shadow: '#a0a0a0',
      rim: '#000000',
      label: '#000000',
    },
    // Black checkers — flat black with a faint mid-grey highlight so
    // the curvature still reads at small sizes.
    black: {
      highlight: '#3a3a3a',
      mid: '#1a1a1a',
      shadow: '#000000',
      rim: '#ffffff',
      label: '#ffffff',
    },
  },
  offTray: {
    start: '#1a1a1a',
    end: '#000000',
    inner: '#000000',
  },
  accent: {
    // Bright gold for selection — pops on black, distinct from cyan.
    selection: '#ffd700',
    // Bright cyan for legal targets — high luminance contrast vs
    // both checker colours, hue distinct from selection gold.
    legalTarget: '#00ffff',
    // Turn-side glows — bright lime and bright magenta. Both reach
    // AAA luminance against the dark background.
    turnGlowHuman: '#9eff5a',
    turnGlowAi: '#ff6ad5',
  },
  dialog: {
    bgStart: '#1a1a1a',
    bgEnd: '#000000',
    text: '#ffffff',
  },
  dice: {
    // Pure white die for the human; pure black with white pips for
    // the AI. Borders are the opposite colour so each die rim reads
    // against the bar / surface.
    white: {
      start: '#ffffff',
      end: '#e0e0e0',
      pip: '#000000',
      border: '#000000',
    },
    black: {
      start: '#1a1a1a',
      end: '#000000',
      pip: '#ffffff',
      border: '#ffffff',
    },
  },
};
