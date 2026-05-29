/**
 * Traditional theme — Sprint 9.
 *
 * The single canonical visual palette + gradient definitions for the
 * Phase 1 "traditional" wood-grain theme (PRD §3.8). Phase 2 will add
 * a sibling `highContrast.ts` exposing the same shape; the Settings
 * panel's currently-locked `theme: 'traditional'` field reads from this
 * module so swapping themes is a one-import change.
 *
 * **Architectural note.** Lives under `src/themes/` per PRD §5.2. The
 * file is pure — exports plain data, no DOM, no React. UI components
 * import the colours; SVG `<defs>` blocks reference the gradient ids.
 *
 * **Colourblind contrast.** The light-vs-dark wood for triangles and
 * the ivory-vs-walnut checkers stay distinguishable under deuteranopia
 * and protanopia simulation: the chosen tones differ in luminance (not
 * just hue), which is the colour-blindness-safe property.
 */

/**
 * The shape every theme must implement. Phase 2's `high-contrast` theme
 * will export the same shape — adding it is "write a sibling file,
 * register it in `themes/index.ts`, and let Settings pick it up."
 */
export interface ThemeColors {
  /** Page background behind the board (leather/felt look). */
  readonly background: {
    readonly start: string;
    readonly end: string;
  };
  /** Wood grain on the board frame (rails). */
  readonly frame: {
    readonly light: string;
    readonly mid: string;
    readonly dark: string;
  };
  /** Inner playing surface. */
  readonly surface: {
    readonly light: string;
    readonly dark: string;
  };
  /** Triangle (point) inlay colours. */
  readonly point: {
    readonly lightTop: string;
    readonly lightBottom: string;
    readonly darkTop: string;
    readonly darkBottom: string;
    readonly numberLabel: string;
  };
  /** The bar dividing the two halves. */
  readonly bar: {
    readonly start: string;
    readonly mid: string;
    readonly end: string;
  };
  /** Checkers — ivory cream and dark walnut/chocolate. */
  readonly checker: {
    readonly white: {
      readonly highlight: string;
      readonly mid: string;
      readonly shadow: string;
      readonly rim: string;
      readonly label: string;
    };
    readonly black: {
      readonly highlight: string;
      readonly mid: string;
      readonly shadow: string;
      readonly rim: string;
      readonly label: string;
    };
  };
  /** Off-tray (bear-off) wooden trim. */
  readonly offTray: {
    readonly start: string;
    readonly end: string;
    readonly inner: string;
  };
  /** Selection / highlight accents. */
  readonly accent: {
    readonly selection: string;
    readonly legalTarget: string;
    readonly turnGlowHuman: string;
    readonly turnGlowAi: string;
  };
  /**
   * Modal dialog backgrounds (Settings, Rules help, Resign confirm,
   * etc.). Kept separate from `frame.*` because some themes (Modern)
   * have a light frame that's unreadable behind dialog text — the
   * dialog needs to be darker than the frame in those cases. Every
   * theme must populate this field; the theme-registry test fails
   * otherwise.
   */
  readonly dialog: {
    /** Top of the vertical gradient on the dialog body. */
    readonly bgStart: string;
    /** Bottom of the vertical gradient on the dialog body. */
    readonly bgEnd: string;
    /** Body text colour, must contrast strongly with the gradient. */
    readonly text: string;
  };
  /** Dice — colour-coded by the side that rolled them. */
  readonly dice: {
    /** Ivory die — white player. */
    readonly white: {
      readonly start: string;
      readonly end: string;
      readonly pip: string;
      readonly border: string;
    };
    /** Dark walnut die — black player. */
    readonly black: {
      readonly start: string;
      readonly end: string;
      readonly pip: string;
      readonly border: string;
    };
  };
}

/**
 * Stable SVG `<linearGradient>` / `<radialGradient>` ids used by the
 * board's `<defs>` block. Keeping them as named constants prevents
 * string drift between defs and consumers.
 */
export const GRADIENT_IDS = {
  frame: 'g-frame',
  surfaceLeft: 'g-surface-left',
  surfaceRight: 'g-surface-right',
  pointLightDown: 'g-point-light-down',
  pointLightUp: 'g-point-light-up',
  pointDarkDown: 'g-point-dark-down',
  pointDarkUp: 'g-point-dark-up',
  bar: 'g-bar',
  checkerWhite: 'g-checker-white',
  checkerBlack: 'g-checker-black',
  offTray: 'g-off-tray',
  /**
   * Ivory die gradient (the white player's dice). Same family as the
   * existing dice — kept under this id for compatibility with any
   * non-test consumers.
   */
  dice: 'g-dice',
  /**
   * Dark walnut die gradient (the black player's dice). Derived from
   * the same `checker.black` highlight/mid family — same wood tone as
   * the dark checkers, slightly brighter so the pips read at die
   * scale.
   */
  diceDark: 'g-dice-dark',
} as const;

/** Filter ids — used for soft drop-shadows on checkers and dice. */
export const FILTER_IDS = {
  checkerShadow: 'f-checker-shadow',
  diceShadow: 'f-dice-shadow',
} as const;

/**
 * Traditional palette. Values chosen for warmth, low saturation, and
 * adequate luminance contrast under common colour-blindness types
 * (deuteranopia, protanopia, tritanopia — see header note).
 */
export const traditionalColors: ThemeColors = {
  background: {
    start: '#1f2c20', // deep felt green
    end: '#0d1410',
  },
  frame: {
    light: '#7a4a23',
    mid: '#5a3115',
    dark: '#3a1d09',
  },
  surface: {
    light: '#c9a279',
    dark: '#9b6b3f',
  },
  point: {
    // Light triangles — beige inlay.
    lightTop: '#f0d9b5',
    lightBottom: '#d8b88a',
    // Dark triangles — walnut inlay.
    darkTop: '#7a4a23',
    darkBottom: '#4a2a10',
    // Cream against the dark walnut frame — `#3a2a18` (the previous
    // value) was visually identical to the frame, making the labels
    // invisible (bug 2026-05-26). The CSS class `.gammon-point-label`
    // in styles.css is the canonical source for the SVG `<text>` fill;
    // this constant exists for any code path that wants the colour
    // value directly (none currently).
    numberLabel: '#e8dcb8',
  },
  bar: {
    start: '#6a3d1a',
    mid: '#4a2810',
    end: '#2a1606',
  },
  checker: {
    white: {
      highlight: '#fff8e8',
      mid: '#e8dcb8',
      shadow: '#9c8b62',
      rim: '#5a4828',
      label: '#3a2a18',
    },
    black: {
      highlight: '#5a3a22',
      mid: '#3a2210',
      shadow: '#1a0d04',
      rim: '#0a0502',
      label: '#f0d9b5',
    },
  },
  offTray: {
    start: '#6a3d1a',
    end: '#3a1d09',
    inner: '#2a1606',
  },
  accent: {
    selection: '#f4d35e', // warm gold against the wood
    legalTarget: '#7fb069', // sage green (colourblind-distinct vs gold)
    turnGlowHuman: '#a8d8a8',
    turnGlowAi: '#d8a8a8',
  },
  dialog: {
    // Same walnut gradient as the frame — Classic's frame is already
    // dark enough that cream text reads cleanly.
    bgStart: '#7a4a23',
    bgEnd: '#3a1d09',
    text: '#f0d9b5',
  },
  dice: {
    // White player's dice — ivory body, dark pips. (Same values as the
    // pre-refactor single dice family; kept under `white` so existing
    // tokens can be referenced by name now that there are two flavours.)
    white: {
      start: '#fdfdfb',
      end: '#e8e4d8',
      pip: '#1a1208',
      border: '#3a2a18',
    },
    // Black player's dice — dark walnut body, cream pips. The body
    // tones derive from `checker.black.highlight` and `checker.black.mid`
    // (the same walnut family as the dark checkers) so the colour-coding
    // reads as "the dark side rolled these"; the pips use the white
    // checker label tone (`#f0d9b5`) for AAA contrast on the dark body.
    black: {
      start: '#5a3a22', // = checker.black.highlight
      end: '#3a2210', //  = checker.black.mid
      pip: '#f0d9b5', //  = checker.black.label / point.lightTop family
      border: '#0a0502', // = checker.black.rim
    },
  },
};

/**
 * Animation timings (ms) — read by the UI to keep durations consistent
 * across components. CSS `--gammon-anim-*` custom properties mirror
 * these values via `styles.css`.
 *
 * The slide duration moved 150 -> 350 (ADR-0013) and then 350 -> 600
 * after further playtesting feedback that AI moves were still hard to
 * track at 350. The AI per-move cycle default moved 700 -> 1200 ms in
 * the same pass; the preview flash/hold scaled linearly to 257/343 ms
 * to match. Hit-to-bar stays at 250 ms — it co-occurs with a normal
 * slide and a longer travel would delay the visual settle.
 *
 * ADR-0015 walks the slide back from 600 -> 400 ms now that the move
 * actually animates (the previous architecture re-mounted the
 * `<Checker>` per render, so the transition rule never fired and the
 * 600 ms felt right because it was effectively unused). With a real
 * slide running, 400 ms reads cleanly without dragging. The AI cycle
 * default stays at 1200 ms — flash/slide/hold scales to roughly
 * 257 / 600 / 343 by the linear ratio in `GameProvider`, so a 400 ms
 * CSS slide finishes well within the SLIDE phase and the destination
 * cue still lands on a settled checker.
 */
export const animationDurations = {
  /** Checker slide between points / bar / off-tray. */
  checkerSlideMs: 400,
  /** Hit-to-bar travel. Faster than a normal slide because it co-occurs
   *  with the slide of the hitting checker — overshooting it here would
   *  delay the visual settle. */
  hitToBarMs: 250,
  /** Dice tumble before settling on the rolled value. */
  diceTumbleMs: 400,
  /** Subtle glow that flashes on turn handoff. */
  turnHandoffMs: 500,
  /** AI move-preview flash on the source point (before the slide). */
  aiPreviewFlashMs: 257,
  /** AI move-preview hold on the destination point (after the slide). */
  aiPreviewHoldMs: 343,
} as const;

/** Font stacks. We choose a system stack to keep the offline-first
 *  invariant intact (PRD non-functional: offline). Web fonts would
 *  add a network dependency on first paint. The serif stack mimics
 *  classical book typography (Crimson / Garamond family); the sans
 *  stack is a clean platform default. Documented in ADR-0011. */
export const fonts = {
  serif:
    '"Iowan Old Style", "Palatino Linotype", "Book Antiqua", "Hoefler Text", Palatino, Georgia, serif',
  sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
} as const;
