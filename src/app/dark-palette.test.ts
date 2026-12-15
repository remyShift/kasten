import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { StatusColor } from '@/settings/config-values';
import { statusColorToken } from '@/shared/ui/status-colors';

/** WCAG AA: text, then a mark that carries meaning (a status's border, a drawer's edge). */
const READABLE_TEXT = 4.5;
const VISIBLE_MARK = 3;
/** Two papers laid flat on each other, told apart by their shade alone. */
const DISTINCT_PAPER = 1.3;
/** How far apart two shades of one colour may sit on the colour wheel, in degrees. */
const SAME_HUE = 15;

const css = readFileSync(new URL('./globals.css', import.meta.url), 'utf8');
const light = tokensIn(css.slice(css.indexOf('@theme static'), css.indexOf('@layer base')));
const dark = { ...light, ...tokensIn(css.slice(css.indexOf(":root[data-theme='dark']"))) };

describe('the dark palette', () => {
  it.each(['ink', 'muted', 'accent-text', 'stamp', 'placeholder'])('keeps %s readable on every surface', (text) => {
    for (const surface of ['desk', 'card', 'kraft'])
      expect(contrast(text, surface), `${text} on ${surface}`).toBeGreaterThanOrEqual(READABLE_TEXT);
  });

  it('keeps the kraft’s ink readable on it', () => {
    expect(contrast('kraft-ink', 'kraft')).toBeGreaterThanOrEqual(READABLE_TEXT);
  });

  it('keeps the text on the accent readable', () => {
    expect(contrast('on-accent', 'accent')).toBeGreaterThanOrEqual(READABLE_TEXT);
  });

  it('keeps the text in the accent’s colour in its hue, as the registers end their scale of days on it', () => {
    expect(Math.abs(hueOf(colorOf('accent-text')) - hueOf(colorOf('accent')))).toBeLessThanOrEqual(SAME_HUE);
  });

  it.each<[StatusColor, number, number]>([
    ['orange', 15, 40],
    ['ochre', 35, 70],
    ['green', 100, 160],
    ['teal', 170, 200],
    ['blue', 205, 235],
    ['purple', 250, 290],
  ])('gives a status named %s a colour of that name', (name, from, to) => {
    const hue = hueOf(resolved(statusColorToken(name)));
    expect(hue).toBeGreaterThanOrEqual(from);
    expect(hue).toBeLessThanOrEqual(to);
  });

  it.each(['drawer-1', 'drawer-2', 'drawer-3', 'drawer-4', 'drawer-5', 'drawer-6', 'drawer-7', 'alarm'])(
    'keeps %s visible on every surface',
    (mark) => {
      for (const surface of ['desk', 'card', 'kraft'])
        expect(contrast(mark, surface), `${mark} on ${surface}`).toBeGreaterThanOrEqual(VISIBLE_MARK);
    },
  );

  it.each(['card', 'kraft'])('tells a %s laid on the cork from it', (paper) => {
    expect(contrast(paper, 'cork')).toBeGreaterThanOrEqual(DISTINCT_PAPER);
  });

  it('draws an edge and its shadow as one block', () => {
    expect(colorOf('edge')).toBe(colorOf('solid-shadow'));
  });
});

function tokensIn(block: string): Record<string, string> {
  return Object.fromEntries(
    [...block.matchAll(/--color-([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]),
  );
}

function colorOf(token: string): string {
  return resolved(dark[token] ?? '');
}

function resolved(value: string): string {
  const alias = /^var\(--color-([\w-]+)\)$/.exec(value)?.[1];
  return alias ? colorOf(alias) : value;
}

function contrast(one: string, other: string): number {
  const [darker = 0, lighter = 0] = [luminance(colorOf(one)), luminance(colorOf(other))].toSorted(
    (left, right) => left - right,
  );
  return (lighter + 0.05) / (darker + 0.05);
}

/** Relative luminance, as WCAG 2 defines it. */
function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = channelsOf(hex).map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** The angle on the colour wheel: 0 is red, 120 green, 240 blue. */
function hueOf(hex: string): number {
  const [red = 0, green = 0, blue = 0] = channelsOf(hex);
  const angle = Math.atan2(Math.sqrt(3) * (green - blue), 2 * red - green - blue) * (180 / Math.PI);
  return (angle + 360) % 360;
}

function channelsOf(hex: string): number[] {
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255);
}
