/**
 * The order of a pinned project's titles and values. The lists render on the server and again in the
 * browser, so they sort with one fixed collation rather than each runtime's default language, which
 * could order them differently and make the two renders disagree. Case and accents are set aside.
 */
const COLLATION = new Intl.Collator('en', { sensitivity: 'base' });

export function compareText(left: string, right: string): number {
  return COLLATION.compare(left, right);
}
