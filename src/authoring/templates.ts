import dayjs, { type ManipulateType } from 'dayjs';
import { formatDate } from '@/shared/dates';
import type { VaultAccess } from './vault-access';

export interface TemplateFormats {
  dateFormat: string;
  timeFormat: string;
}

export const DEFAULT_TEMPLATE_FORMATS: TemplateFormats = { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' };

export interface TemplateContext {
  title: string;
  now: Date;
  locale: string;
  formats: TemplateFormats;
}

const VARIABLE = /\{\{\s*(title|date|time)\s*(?::([^}]*))?\}\}/gi;

export function renderTemplate(template: string, context: TemplateContext): string {
  return template.replace(VARIABLE, (_match, name: string, format: string | undefined) => {
    const variable = name.toLowerCase();
    if (variable === 'title') return context.title;
    const fallback = variable === 'date' ? context.formats.dateFormat : context.formats.timeFormat;
    return formatDate(context.now, format?.trim() || fallback, context.locale);
  });
}

export interface DailyTemplateContext {
  date: Date;
  now: Date;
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
 * As Obsidian's Daily notes plugin does: `{{date}}` and `{{title}}` are the note's name, `{{time}}` the time of
 * creation.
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

export function withTemplate(rendered: string | null, text: string): string {
  if (!rendered) return text;
  if (!text.trim()) return rendered;
  return `${rendered.replace(/\s+$/, '')}\n\n${text}`;
}

export async function readTemplate(vault: Pick<VaultAccess, 'readNote'>, path: string | null): Promise<string | null> {
  if (!path) return null;
  return vault.readNote(path.toLowerCase().endsWith('.md') ? path : `${path}.md`);
}
