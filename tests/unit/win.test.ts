import { describe, expect, it } from 'vitest';
import { checkGameOver } from '../../src/rules/win';
import { emptyBoard, placeChecker } from '../../src/rules/board';
import {
  STARTING_POSITION,
  WHITE_BACKGAMMON_BAR_SCENARIO,
  WHITE_BACKGAMMON_SCENARIO,
  WHITE_GAMMON_SCENARIO,
  WHITE_NEAR_WIN,
} from '../fixtures/positions';

describe('rules/win: checkGameOver — null path', () => {
  it('returns null on the starting position', () => {
    expect(checkGameOver(STARTING_POSITION())).toBeNull();
  });

  it('returns null mid-bear-off (some borne off but not all 15)', () => {
    expect(checkGameOver(WHITE_NEAR_WIN())).toBeNull();
  });
});

describe('rules/win: checkGameOver — normal win', () => {
  it('returns a normal win (1 point) when winner has 15 off and loser has at least 1 off', () => {
    // Take WHITE_NEAR_WIN and bear off the 15th to make white the winner.
    let b = WHITE_NEAR_WIN();
    // Move the lone white from point 1 to 'off' manually.
    const points = b.points.slice();
    points[1] = { count: 0, side: null };
    b = { ...b, points, off: { ...b.off, white: 15 } };
    const r = checkGameOver(b);
    expect(r).not.toBeNull();
    expect(r!.winner).toBe('white');
    expect(r!.loser).toBe('black');
    expect(r!.type).toBe('normal');
    expect(r!.points).toBe(1);
  });
});

describe('rules/win: checkGameOver — gammon vs backgammon', () => {
  it('classifies a gammon (2 points): loser has 0 off, none in winner home, none on bar', () => {
    // Bear off the last white checker manually.
    let b = WHITE_GAMMON_SCENARIO();
    const points = b.points.slice();
    points[1] = { count: 0, side: null };
    b = { ...b, points, off: { ...b.off, white: 15 } };
    const r = checkGameOver(b);
    expect(r).not.toBeNull();
    expect(r!.type).toBe('gammon');
    expect(r!.points).toBe(2);
    expect(r!.winner).toBe('white');
  });

  it('classifies a backgammon (3 points) when loser has a checker in winner home', () => {
    let b = WHITE_BACKGAMMON_SCENARIO();
    const points = b.points.slice();
    points[1] = { count: 0, side: null };
    b = { ...b, points, off: { ...b.off, white: 15 } };
    const r = checkGameOver(b);
    expect(r).not.toBeNull();
    expect(r!.type).toBe('backgammon');
    expect(r!.points).toBe(3);
  });

  it('classifies a backgammon (3 points) when loser has a checker on the bar', () => {
    let b = WHITE_BACKGAMMON_BAR_SCENARIO();
    const points = b.points.slice();
    points[1] = { count: 0, side: null };
    b = { ...b, points, off: { ...b.off, white: 15 } };
    const r = checkGameOver(b);
    expect(r).not.toBeNull();
    expect(r!.type).toBe('backgammon');
    expect(r!.points).toBe(3);
  });

  it('classifies a normal win when loser has at least one off (even if a checker is in winner home)', () => {
    // Engineered scenario: white wins; black has 1 off AND a checker in
    // white's home. Per the rules, ANY off => normal (not backgammon).
    let b = emptyBoard();
    for (let i = 0; i < 15; i++) b = placeChecker(b, 'white', 'off');
    b = placeChecker(b, 'black', 'off');
    b = placeChecker(b, 'black', 4); // in white's home
    for (let i = 0; i < 13; i++) b = placeChecker(b, 'black', 24);
    const r = checkGameOver(b);
    expect(r!.type).toBe('normal');
    expect(r!.points).toBe(1);
  });
});

describe('rules/win: checkGameOver — black side', () => {
  it('classifies a black gammon (white has 0 off, none in black home, none on bar)', () => {
    let b = emptyBoard();
    for (let i = 0; i < 15; i++) b = placeChecker(b, 'black', 'off');
    // White: 0 off, all 15 sit on point 1 (NOT in black home which is 19..24).
    for (let i = 0; i < 15; i++) b = placeChecker(b, 'white', 1);
    const r = checkGameOver(b);
    expect(r).not.toBeNull();
    expect(r!.winner).toBe('black');
    expect(r!.loser).toBe('white');
    expect(r!.type).toBe('gammon');
  });

  it('classifies a black backgammon (white in black home)', () => {
    let b = emptyBoard();
    for (let i = 0; i < 15; i++) b = placeChecker(b, 'black', 'off');
    // One white in black's home (point 22), rest on point 1.
    b = placeChecker(b, 'white', 22);
    for (let i = 0; i < 14; i++) b = placeChecker(b, 'white', 1);
    const r = checkGameOver(b);
    expect(r!.winner).toBe('black');
    expect(r!.type).toBe('backgammon');
  });

  it('classifies a black normal win (white has at least one off)', () => {
    let b = emptyBoard();
    for (let i = 0; i < 15; i++) b = placeChecker(b, 'black', 'off');
    b = placeChecker(b, 'white', 'off');
    for (let i = 0; i < 14; i++) b = placeChecker(b, 'white', 1);
    const r = checkGameOver(b);
    expect(r!.winner).toBe('black');
    expect(r!.type).toBe('normal');
  });
});
