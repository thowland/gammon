import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { DiceTray } from '../../src/ui/DiceTray';
import { GRADIENT_IDS } from '../../src/themes';

/**
 * DiceTray — Sprint 11 fit-and-finish (ADR-0014).
 *
 * Two changes verified here:
 *   1. When `dice === null` no die rect / placeholder is rendered.
 *   2. The dice are colour-coded by the side that rolled them: white
 *      uses the ivory `g-dice` gradient, black uses the dark walnut
 *      `g-dice-dark` gradient. The pip colour also flips so contrast
 *      reads at AAA on either body.
 */

function svgWrap(children: React.ReactElement): HTMLElement {
  // DiceTray returns an SVG group; wrap it in a real <svg> so the
  // tested children are valid and queryable.
  const { container } = render(<svg>{children}</svg>);
  return container;
}

describe('DiceTray: empty state', () => {
  it('renders no die elements when dice are null', () => {
    const c = svgWrap(<DiceTray dice={null} side="white" />);
    expect(c.querySelector('[data-testid="dice-tray"]')).not.toBeNull();
    expect(c.querySelector('[data-testid="die-1"]')).toBeNull();
    expect(c.querySelector('[data-testid="die-2"]')).toBeNull();
    // No placeholder text either.
    expect(c.querySelector('text')).toBeNull();
  });
});

describe('DiceTray: side colour-coding', () => {
  it('renders ivory dice with the g-dice gradient when side="white"', () => {
    const c = svgWrap(<DiceTray dice={{ d1: 3, d2: 5 }} side="white" />);
    expect(c.querySelector('[data-testid="dice-tray"]')?.getAttribute('data-side')).toBe('white');
    const die1 = c.querySelector('[data-testid="die-1"]');
    expect(die1).not.toBeNull();
    expect(die1?.getAttribute('data-side')).toBe('white');
    const rect = die1!.querySelector('rect');
    expect(rect?.getAttribute('fill')).toBe(`url(#${GRADIENT_IDS.dice})`);
  });

  it('renders dark dice with the g-dice-dark gradient when side="black"', () => {
    const c = svgWrap(<DiceTray dice={{ d1: 4, d2: 6 }} side="black" />);
    expect(c.querySelector('[data-testid="dice-tray"]')?.getAttribute('data-side')).toBe('black');
    const die1 = c.querySelector('[data-testid="die-1"]');
    expect(die1).not.toBeNull();
    expect(die1?.getAttribute('data-side')).toBe('black');
    const rect = die1!.querySelector('rect');
    expect(rect?.getAttribute('fill')).toBe(`url(#${GRADIENT_IDS.diceDark})`);
  });

  it('pip colour is dark on white dice and cream on black dice', () => {
    // White dice — pip is the dark dice.white.pip colour (#1a1208).
    const cWhite = svgWrap(<DiceTray dice={{ d1: 3, d2: 5 }} side="white" />);
    const whitePip = cWhite.querySelector('[data-testid="die-1"] circle');
    expect(whitePip?.getAttribute('fill')).toBe('#1a1208');
    // Black dice — pip is the cream dice.black.pip colour (#f0d9b5).
    const cBlack = svgWrap(<DiceTray dice={{ d1: 3, d2: 5 }} side="black" />);
    const blackPip = cBlack.querySelector('[data-testid="die-1"] circle');
    expect(blackPip?.getAttribute('fill')).toBe('#f0d9b5');
  });
});
