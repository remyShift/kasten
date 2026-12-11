import { formatDate, parseLeadingDate } from '@/shared/dates';
import { titleOf } from './note-meta';

export interface DailySettings {
  folder: string;
  /** Path of a daily note inside `folder`, in Obsidian format tokens, e.g. "YYYY/MMMM/DD-MM-YYYY". */
  pathFormat: string;
  locale: string;
}

export function dailyNotePath(date: Date, settings: DailySettings): string {
  const inner = `${formatDate(date, settings.pathFormat, settings.locale)}.md`;
  return settings.folder ? `${settings.folder}/${inner}` : inner;
}

/** Daily notes found anywhere under the daily folder, newest first. */
export function findDailyNotes(paths: string[], settings: DailySettings): { path: string; date: Date }[] {
  const nameFormat = settings.pathFormat.split('/').pop() ?? settings.pathFormat;
  const prefix = settings.folder ? `${settings.folder}/` : '';
  return paths
    .filter((p) => p.startsWith(prefix))
    .map((path) => {
      const title = titleOf(path);
      const date = parseLeadingDate(title, nameFormat, settings.locale);
      const exact = date !== null && formatDate(date, nameFormat, settings.locale) === title;
      return exact ? { path, date } : null;
    })
    .filter((d): d is { path: string; date: Date } => d !== null)
    .sort((a, b) => b.date.getTime() - a.date.getTime());
}
