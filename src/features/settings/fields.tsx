'use client';

import { useId, useState, type ReactNode } from 'react';
import type { Messages } from '@/shared/i18n/fr';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { linesOf, parseJsonObject } from './config-fields';

export type FieldKey = keyof Messages['settings']['fields'];

/** Two spaces, as the config file is written (ADR 0018). */
const JSON_INDENT = 2;

interface FieldProps<T> {
  name: FieldKey;
  value: unknown;
  onChange: (value: T | undefined) => void;
  /** What the config refused at this field on the last save. */
  issues: string[];
}

/** A line of text; emptied, the key leaves the file. */
export function TextField({ name, value, onChange, issues }: FieldProps<string>) {
  return (
    <Field name={name} issues={issues}>
      {(id) => (
        <input
          id={id}
          className="field text-14"
          value={asText(value)}
          onChange={(event) => onChange(event.target.value || undefined)}
        />
      )}
    </Field>
  );
}

/** A longer text, kept as typed; emptied, the key leaves the file. */
export function LongTextField({ name, value, onChange, issues }: FieldProps<string>) {
  return (
    <Field name={name} issues={issues}>
      {(id) => (
        <textarea
          id={id}
          rows={4}
          className="field text-14"
          value={asText(value)}
          onChange={(event) => onChange(event.target.value || undefined)}
        />
      )}
    </Field>
  );
}

/** A list typed one item per line. The text is kept as typed, so an empty line can be on its way to an item. */
export function LinesField({ name, value, onChange, issues }: FieldProps<string[]>) {
  const [text, setText] = useState(() => (Array.isArray(value) ? value.join('\n') : ''));
  return (
    <Field name={name} issues={issues}>
      {(id) => (
        <textarea
          id={id}
          rows={3}
          className="field font-code text-13"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            onChange(linesOf(event.target.value));
          }}
        />
      )}
    </Field>
  );
}

/** A JSON object; while the text is not one, the config keeps the last one that was and `onValidity` says so. */
export function JsonField({
  name,
  value,
  onChange,
  issues,
  onValidity,
}: FieldProps<Record<string, unknown>> & { onValidity: (valid: boolean) => void }) {
  const copy = useMessages().settings;
  const [text, setText] = useState(() => (value === undefined ? '' : JSON.stringify(value, null, JSON_INDENT)));
  const parsed = parseJsonObject(text);
  const notJson = parsed.ok ? null : <p className="text-13 leading-snug text-stamp">{copy.notJson}</p>;
  return (
    <Field name={name} issues={issues} extra={notJson}>
      {(id) => (
        <textarea
          id={id}
          rows={3}
          className="field font-code text-13"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            const next = parseJsonObject(event.target.value);
            onValidity(next.ok);
            if (next.ok) onChange(next.value);
          }}
        />
      )}
    </Field>
  );
}

/** One value among a few, each with its label; a key left out shows its default. */
export function SelectField<T extends string>({
  name,
  value,
  onChange,
  issues,
  options,
  fallback,
}: FieldProps<T> & { options: Record<T, string>; fallback: T }) {
  const current = typeof value === 'string' && value in options ? (value as T) : fallback;
  return (
    <Field name={name} issues={issues}>
      {(id) => (
        <select
          id={id}
          className="field text-14"
          value={current}
          onChange={(event) => onChange(event.target.value as T)}
        >
          {(Object.entries(options) as [T, string][]).map(([option, text]) => (
            <option key={option} value={option}>
              {text}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

/** A text of a list item (a tab, a drawer, a shelf); emptied, the key leaves the item. */
export function ItemTextField({
  label,
  hint,
  value,
  onChange,
  issues,
  maxLength,
}: {
  label: string;
  hint?: string;
  value: unknown;
  onChange: (value: string | undefined) => void;
  issues: string[];
  maxLength?: number;
}) {
  return (
    <Labelled label={label} hint={hint} issues={issues}>
      {(id) => (
        <input
          id={id}
          className="field text-14"
          value={asText(value)}
          maxLength={maxLength}
          onChange={(event) => onChange(event.target.value || undefined)}
        />
      )}
    </Labelled>
  );
}

/** One value among a few for a list item; a key left out shows its default. */
export function ItemSelectField<T extends string>({
  label,
  value,
  onChange,
  issues,
  options,
  fallback,
}: {
  label: string;
  value: unknown;
  onChange: (value: T) => void;
  issues: string[];
  options: Record<T, string>;
  fallback: T;
}) {
  const current = typeof value === 'string' && value in options ? (value as T) : fallback;
  return (
    <Labelled label={label} issues={issues}>
      {(id) => (
        <select
          id={id}
          className="field text-14"
          value={current}
          onChange={(event) => onChange(event.target.value as T)}
        >
          {(Object.entries(options) as [T, string][]).map(([option, text]) => (
            <option key={option} value={option}>
              {text}
            </option>
          ))}
        </select>
      )}
    </Labelled>
  );
}

/** A field of the config, labelled and explained by its key. */
function Field({
  name,
  issues,
  extra,
  children,
}: {
  name: FieldKey;
  issues: string[];
  extra?: ReactNode;
  children: (id: string) => ReactNode;
}) {
  const { label, hint } = useMessages().settings.fields[name];
  return (
    <Labelled label={label} hint={hint} issues={issues} extra={extra}>
      {children}
    </Labelled>
  );
}

/** A control with its label, its hint and what was refused. */
export function Labelled({
  label,
  hint,
  issues,
  extra,
  children,
}: {
  label: string;
  hint?: string;
  issues: string[];
  extra?: ReactNode;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-grotesk text-15 font-bold">
        {label}
      </label>
      {children(id)}
      {hint && <p className="text-13 leading-snug text-muted">{hint}</p>}
      {extra}
      <Issues issues={issues} />
    </div>
  );
}

/** What the config refused at a field, a list or an item. */
export function Issues({ issues }: { issues: string[] }) {
  return issues.map((issue) => (
    <p key={issue} className="text-13 leading-snug text-stamp">
      {issue}
    </p>
  ));
}

const asText = (value: unknown) => (typeof value === 'string' ? value : '');
