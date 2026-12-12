import dayjs, { type ManipulateType } from 'dayjs';
import { readFile } from 'node:fs/promises';
import { formatDate } from '@/shared/dates';
import { resolveVaultPath } from '@/shared/vault-path';

/** Default formats of `{{date}}` and `{{time}}`, from Obsidian's Templates settings. */
export interface TemplateFormats {
  dateFormat: string;
  timeFormat: string;
}

export const DEFAULT_TEMPLATE_FORMATS: TemplateFormats = { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' };

export interface TemplateContext {
  title: string;
  now: Date;
  /** Locale of month and weekday names. */
  locale: string;
  formats: TemplateFormats;
}

const VARIABLE = /\{\{\s*(title|date|time)\s*(?::([^}]*))?\}\}/gi;

/** Fills a template written in the syntax of Obsidian's core Templates plugin; other variables are left as they are. */
export function renderTemplate(template: string, context: TemplateContext): string {
  return template.replace(VARIABLE, (_match, name: string, format: string | undefined) => {
    const variable = name.toLowerCase();
    if (variable === 'title') return context.title;
    const fallback = variable === 'date' ? context.formats.dateFormat : context.formats.timeFormat;
    return formatDate(context.now, format?.trim() || fallback, context.locale);
  });
}

export interface DailyTemplateContext {
  /** The daily note's date. */
  date: Date;
  /** When the note is created: gives `{{time}}`. */
  now: Date;
  /** Format of the daily note's file name. */
  format: string;
  locale: string;
}

/** Offset units of `{{date+1d}}`, as moment reads them: `M` is a month, `m` a minute. */
function shift(date: dayjs.Dayjs, amount: number, unit: string): dayjs.Dayjs {
  if (unit === 'M') return date.add(amount, 'month');
  if (unit === 'm') return date.add(amount, 'minute');
  const lower = unit.toLowerCase();
  if (lower === 'q') return date.add(amount * 3, 'month');
  const units: Record<string, ManipulateType> = { y: 'year', w: 'week', d: 'day', h: 'hour', s: 'second' };
  return units[lower] ? date.add(amount, units[lower]) : date;
}

/**
 * Fills a daily template as Obsidian's Daily notes plugin does (obsidian-daily-notes-interface):
 * `{{date}}` and `{{title}}` are the note's name, `{{time}}` the time of creation, `{{date:FORMAT}}`
 * and `{{date+1d:FORMAT}}` format the note's date, `{{yesterday}}` and `{{tomorrow}}` use the daily format.
 */
export function renderDailyTemplate(template: string, context: DailyTemplateContext): string {
  const at = (date: dayjs.Dayjs, format: string) => date.locale(context.locale).format(format);
  const now = dayjs(context.now);
  const day = dayjs(context.date).hour(now.hour()).minute(now.minute()).second(now.second());
  const name = at(day, context.format);
  return template
    .replace(/\{\{\s*date\s*\}\}/gi, name)
    .replace(/\{\{\s*time\s*\}\}/gi, at(now, 'HH:mm'))
    .replace(/\{\{\s*title\s*\}\}/gi, name)
    .replace(
      /\{\{\s*(?:date|time)\s*(?:([+-]\d+)([yqmwdhs]))?\s*(:.+?)?\}\}/gi,
      (_match, amount: string | undefined, unit: string | undefined, format: string | undefined) => {
        const date = amount && unit ? shift(day, Number.parseInt(amount, 10), unit) : day;
        return at(date, format ? format.slice(1).trim() : context.format);
      },
    )
    .replace(/\{\{\s*yesterday\s*\}\}/gi, at(day.subtract(1, 'day'), context.format))
    .replace(/\{\{\s*tomorrow\s*\}\}/gi, at(day.add(1, 'day'), context.format));
}

/** A new note's content: the rendered template, a blank line, then the user's text; either may be missing. */
export function withTemplate(rendered: string | null, text: string): string {
  if (!rendered) return text;
  if (!text.trim()) return rendered;
  return `${rendered.replace(/\s+$/, '')}\n\n${text}`;
}

/**
 * A template's content by its vault path (with or without `.md`), or null when there is none to use.
 * A byte order mark is left out: it belongs to the template's file, not to the note it starts.
 */
export async function readTemplate(vaultDir: string, path: string | null): Promise<string | null> {
  if (!path) return null;
  const file = resolveVaultPath(vaultDir, path.toLowerCase().endsWith('.md') ? path : `${path}.md`);
  if (!file) return null;
  const content = await readFile(file, 'utf8').catch(() => null);
  return content?.replace(/^\uFEFF/, '') ?? null;
}
