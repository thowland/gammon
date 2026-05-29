/**
 * Modern theme — ADR-0023.
 *
 * Clean blues + whites. Inspired by contemporary casino-table
 * laminates and minimalist board-game design — light playing field,
 * cool navy accents, soft silver frame. A counterpoint to the warm
 * walnut of the traditional theme; the muted palette is easier on
 * the eyes during long sessions than the high-contrast theme but
 * still feels distinctly "modern."
 */

import type { ThemeColors } from './traditional';

export const modernColors: ThemeColors = {
  background: {
    // Deep navy radial — frames the lighter board so the eye lands
    // on the play area.
    start: '#1a2740',
    end: '#0c1424',
  },
  frame: {
    // Brushed silver / cool grey rails.
    light: '#c8d0dc',
    mid: '#9aa6b8',
    dark: '#5f6b80',
  },
  surface: {
    // Cool off-white playing field.
    light: '#f4f7fb',
    dark: '#dde4ee',
  },
  point: {
    // Light triangles — soft slate-tinted white.
    lightTop: '#f8fbff',
    lightBottom: '#dbe5f2',
    // Dark triangles — steel blue.
    darkTop: '#3b6aa8',
    darkBottom: '#264c80',
    // Mid-blue against the silver frame — legible at the small
    // 11px font size used for the 1-24 labels.
    numberLabel: '#264c80',
  },
  bar: {
    // Slightly darker than the frame so it reads as a recessed
    // channel between the two halves.
    start: '#7e8aa0',
    mid: '#5f6b80',
    end: '#404a5e',
  },
  checker: {
    // White checkers — pure white with subtle cool shadow.
    white: {
      highlight: '#ffffff',
      mid: '#f0f3f8',
      shadow: '#a5b0c2',
      rim: '#264c80',
      label: '#264c80',
    },
    // Black checkers — deep navy with a brighter steel highlight.
    black: {
      highlight: '#3b6aa8',
      mid: '#1f3a66',
      shadow: '#0c1a30',
      rim: '#0c1a30',
      label: '#f4f7fb',
    },
  },
  offTray: {
    start: '#9aa6b8',
    end: '#5f6b80',
    inner: '#3b4658',
  },
  accent: {
    // Warm amber selection — pops against the cool palette.
    selection: '#ffb84d',
    // Bright teal legal-target — distinct hue vs amber, distinct
    // luminance vs both checker colours.
    legalTarget: '#1ec8c8',
    // Side-of-board turn glows — soft sage vs soft rose, matched
    // luminance so neither side feels visually "louder."
    turnGlowHuman: '#a0d8b0',
    turnGlowAi: '#e8a0a8',
  },
  dialog: {
    // Modern's frame is silver — too light to put cream/white text on.
    // The dialog uses a deep navy gradient (pulled from the page
    // background) so off-white text reads with strong contrast.
    bgStart: '#1a2740',
    bgEnd: '#0c1424',
    text: '#f4f7fb',
  },
  dice: {
    // White die — bright white body, dark navy pips.
    white: {
      start: '#ffffff',
      end: '#e8edf4',
      pip: '#1f3a66',
      border: '#264c80',
    },
    // Navy die — deep blue body, off-white pips.
    black: {
      start: '#3b6aa8',
      end: '#1f3a66',
      pip: '#f4f7fb',
      border: '#0c1a30',
    },
  },
};
