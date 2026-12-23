'use client';

import { formatDate, isDayFormat } from '@/shared/dates';
import type { Messages } from '@/shared/i18n/fr';
import { useMessages } from '@/shared/i18n/use-messages';
import type { DeducedDateFormat } from '@/vault-index/date-format';
import { valueAt, type RawConfig } from './config-fields';
import { TextField } from './fields';

/** Past the twelfth, so the day is not taken for the month. */
const EXAMPLE_DAY = new Date('2026-12-24T00:00');

interface DateFormatFieldProps {
  value: unknown;
  issues: string[];
  onChange: (value: string | undefined) => void;
  deduced: DeducedDateFormat | null;
  config: RawConfig;
}

/** Left empty, it says which format is in force, read in the notes (ADR 0048). */
export function DateFormatField({ deduced, config, ...field }: DateFormatFieldProps) {
  const copy = useMessages().settings.dateFormatNotes;
  const locale = valueAt(config, 'locale');
  const example = (format: string) => formatDate(EXAMPLE_DAY, format, typeof locale === 'string' ? locale : undefined);
  return <TextField {...field} name="dateFormat" note={noteOn(field.value, deduced, { copy, example })} />;
}

function noteOn(
  value: unknown,
  deduced: DeducedDateFormat | null,
  { copy, example }: { copy: Messages['settings']['dateFormatNotes']; example: (format: string) => string },
): string | null {
  if (typeof value === 'string') return isDayFormat(value) ? copy.chosen(example(value)) : null;
  return deduced && copy[deduced.found ? 'found' : 'none'](deduced.format, example(deduced.format));
}
