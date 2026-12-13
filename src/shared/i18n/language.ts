/** The languages the interface is written in. Not the vault's locale, which only names dated files. */
export const LANGUAGES = ['fr', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

export const LANGUAGE_COOKIE = 'kasten.lang';

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

/** Most wanted first; refused ones (q=0) left out. */
function browserLanguages(acceptLanguage: string): string[] {
  return acceptLanguage
    .split(',')
    .map((part, index) => {
      const [tag = '', ...params] = part.trim().split(';');
      const q = params.map((p) => p.trim().toLowerCase()).find((p) => p.startsWith('q='));
      const quality = q === undefined ? 1 : Number(q.slice(2));
      return {
        primary: (tag.trim().split('-')[0] ?? '').toLowerCase(),
        quality: Number.isNaN(quality) ? 0 : Math.min(1, Math.max(0, quality)),
        index,
      };
    })
    .filter((l) => l.primary !== '' && l.quality > 0)
    .sort((a, b) => b.quality - a.quality || a.index - b.index)
    .map((l) => l.primary);
}

export function resolveLanguage(cookie: string | undefined, acceptLanguage: string | null): Language {
  if (isLanguage(cookie)) return cookie;
  return browserLanguages(acceptLanguage ?? '').find(isLanguage) ?? 'en';
}
