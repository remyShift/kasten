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

/** A new note's content: the rendered template, a blank line, then the user's text; either may be missing. */
export function withTemplate(rendered: string | null, text: string): string {
  if (!rendered) return text;
  if (!text.trim()) return rendered;
  return `${rendered.replace(/\s+$/, '')}\n\n${text}`;
}

/** A template's content by its vault path (with or without `.md`), or null when there is none to use. */
export async function readTemplate(vaultDir: string, path: string | null): Promise<string | null> {
  if (!path) return null;
  const file = resolveVaultPath(vaultDir, path.toLowerCase().endsWith('.md') ? path : `${path}.md`);
  if (!file) return null;
  return readFile(file, 'utf8').catch(() => null);
}
