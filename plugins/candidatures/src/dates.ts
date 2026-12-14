import dayjs from 'dayjs';
import advancedFormat from 'dayjs/plugin/advancedFormat';
import localizedFormat from 'dayjs/plugin/localizedFormat';
import 'dayjs/locale/fr';

dayjs.extend(localizedFormat);
dayjs.extend(advancedFormat);

/** The same formats as Kasten's own pages (dayjs). */
export function formatDate(date: Date, format: string, locale = 'en'): string {
  return dayjs(date).locale(locale).format(format);
}
