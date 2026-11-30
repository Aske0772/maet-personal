import { describe, it, expect } from 'vitest';
import { gesture, pull, commits, SWIPE_MAX } from './swipe.js';

describe('swipe til venstre på en række', () => {
  it('afgør først retningen, når fingeren har flyttet sig', () => {
    expect(gesture(-4, 2)).toBe(null);
    expect(gesture(-30, 5)).toBe('swipe');
    expect(gesture(-12, 40)).toBe('scroll');
    // skråt: siden ruller, rækken bliver liggende
    expect(gesture(-20, 18)).toBe('scroll');
  });

  it('rækken følger kun fingeren mod venstre, og kun et stykke', () => {
    expect(pull(30)).toBe(0);
    expect(pull(-40)).toBe(-40);
    expect(pull(-400)).toBe(-SWIPE_MAX);
  });

  it('et kort ryk er ikke nok til at spørge om sletning', () => {
    expect(commits(-30)).toBe(false);
    expect(commits(-60)).toBe(true);
    expect(commits(60)).toBe(false);
  });
});
