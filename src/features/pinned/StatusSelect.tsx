'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { Properties, PropertyValue } from '@/vault-index/frontmatter';

type Problem = { kind: 'conflict'; status: string } | { kind: 'gone' } | { kind: 'failed' };

/** A status as the board shows it: trimmed, a number as text. */
const statusText = (value: PropertyValue | undefined) => (typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '');
const same = (a: PropertyValue | undefined, b: PropertyValue | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * A task's status, changed in place among the board's columns (ADR 0010). The change expects the
 * status as the note wrote it; when it changed on disk meanwhile, nothing is written and the
 * status found there is shown instead.
 */
export function StatusSelect({ path, title, status, rawStatus, columns }: { path: string; title: string; status: string; rawStatus: PropertyValue; columns: string[] }) {
  const t = useMessages();
  const router = useRouter();
  // What the note holds as far as this select knows: the page's data, or what the last answer said.
  // `raw` is null once the note has no status: a change then expects none.
  const [known, setKnown] = useState<{ raw: PropertyValue | null; shown: string }>({ raw: rawStatus, shown: status });
  const [seen, setSeen] = useState(rawStatus);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  if (!same(seen, rawStatus)) {
    // The page brought newer data (a refresh): it wins over what this select last heard.
    setSeen(rawStatus);
    setKnown({ raw: rawStatus, shown: status });
  }

  async function change(next: string) {
    if (next === known.shown) return;
    const previous = known;
    setKnown({ raw: next, shown: next });
    setSaving(true);
    setProblem(null);
    const response = await fetch('/api/tasks', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path, set: { status: next }, expect: { status: previous.raw } }),
    }).catch(() => null);
    setSaving(false);
    if (response?.ok) {
      router.refresh();
    } else if (response?.status === 409) {
      const { properties } = (await response.json()) as { properties: Properties };
      setKnown({ raw: properties.status ?? null, shown: statusText(properties.status) });
      setProblem({ kind: 'conflict', status: statusText(properties.status) });
      router.refresh();
    } else {
      setKnown(previous);
      setProblem(response?.status === 404 ? { kind: 'gone' } : { kind: 'failed' });
    }
  }

  const options = known.shown && !columns.includes(known.shown) ? [...columns, known.shown] : columns;
  return (
    <span className="inline-flex flex-col gap-1">
      <select
        aria-label={t.pinned.statusOf(title)}
        className="field w-auto py-1 font-grotesk text-14 font-bold"
        value={known.shown}
        disabled={saving}
        aria-busy={saving}
        onChange={(e) => change(e.target.value)}
      >
        {!known.shown && <option value="" />}
        {options.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      {problem && (
        <span role="alert" className="max-w-[28em] text-13 text-stamp">
          {problem.kind === 'conflict' ? t.pinned.conflict(problem.status) : problem.kind === 'gone' ? t.pinned.gone : t.pinned.failed}
        </span>
      )}
    </span>
  );
}
