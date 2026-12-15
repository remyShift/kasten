import { STATUS_COLORS, type StatusColor } from '@/settings/config-values';
import { FONTS_ROUTE } from '@/plugins/bundle-paths';
import { statusColorToken } from '@/shared/ui/status-colors';

/**
 * The design system as values, read from the page as the reader sees it (lamp included), for a
 * plugin's `init` (ADR 0031): its frame has none of Kasten's CSS. Renaming one is a change of
 * `apiVersion`.
 */

const COLOR_TOKENS = [
  'desk',
  'card',
  'ink',
  'muted',
  'line',
  'rule',
  'accent',
  'on-accent',
  'accent-text',
  'edge',
  'solid-shadow',
  'stamp',
  'kraft',
  'kraft-ink',
  'kraft-line',
  'placeholder',
  'alarm',
  'drawer-1',
  'drawer-2',
  'drawer-3',
  'drawer-4',
  'drawer-5',
  'drawer-6',
  'drawer-7',
] as const;

const FONT_TOKENS = ['typewriter', 'grotesk', 'serif', 'hand', 'code'] as const;

export interface Typeface {
  family: string;
  url: string;
  weight: string;
  style: string;
  unicodeRange: string;
}

export interface DesignTokens {
  colors: Record<string, string>;
  /** The colour a project note may give a status, by its name (ADR 0020). */
  statusColors: Record<StatusColor, string>;
  /** Each font token's stack, the typefaces' families first. */
  fonts: Record<string, string>;
  typefaces: Typeface[];
}

/** As a stylesheet declares it: `src` is relative to the sheet's own address, `sheetUrl`. */
export type FontFaceDeclaration = Omit<Typeface, 'url'> & { src: string; sheetUrl: string };

export function readDesignTokens(): DesignTokens {
  const style = getComputedStyle(document.documentElement);
  const value = (name: string) => style.getPropertyValue(`--${name}`).trim();
  const colors = Object.fromEntries(COLOR_TOKENS.map((name) => [name, value(`color-${name}`)]));
  const statusColors = Object.fromEntries(
    STATUS_COLORS.map((color) => [color, value(statusColorToken(color).replace(/^var\(--(.+)\)$/, '$1'))]),
  ) as Record<StatusColor, string>;
  const fonts = Object.fromEntries(FONT_TOKENS.map((name) => [name, value(`font-${name}`)]));
  return { colors, statusColors, fonts, typefaces: typefacesOf(fontFaceDeclarations(), document.baseURI) };
}

/** Only the faces whose file Kasten serves itself: the frame's CSP loads no other font. */
export function typefacesOf(declarations: FontFaceDeclaration[], pageUrl: string): Typeface[] {
  return declarations.flatMap(({ family, src, sheetUrl, weight, style, unicodeRange }) => {
    const address = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(src)?.[1];
    if (!address) return [];
    const url = new URL(address, sheetUrl);
    if (url.origin !== new URL(pageUrl).origin || !url.pathname.startsWith(FONTS_ROUTE)) return [];
    return [{ family: family.replace(/^["']|["']$/g, ''), url: url.href, weight, style, unicodeRange }];
  });
}

function fontFaceDeclarations(): FontFaceDeclaration[] {
  return [...document.styleSheets].flatMap((sheet) =>
    rulesOf(sheet)
      .filter((rule): rule is CSSFontFaceRule => rule instanceof CSSFontFaceRule)
      .map(({ style }) => ({
        family: style.getPropertyValue('font-family'),
        src: style.getPropertyValue('src'),
        weight: style.getPropertyValue('font-weight'),
        style: style.getPropertyValue('font-style'),
        unicodeRange: style.getPropertyValue('unicode-range'),
        sheetUrl: sheet.href ?? document.baseURI,
      })),
  );
}

/** Nested rules included (`@layer`, `@media`); a stylesheet from another origin hides its rules. */
function rulesOf(group: CSSStyleSheet | CSSGroupingRule): CSSRule[] {
  let rules: CSSRule[];
  try {
    rules = [...group.cssRules];
  } catch {
    return [];
  }
  return rules.flatMap((rule) => (rule instanceof CSSGroupingRule ? rulesOf(rule) : [rule]));
}
