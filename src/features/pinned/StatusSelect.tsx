'use client';

import { useRouter } from 'next/navigation';
import { useState, type CSSProperties } from 'react';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { Messages } from '@/shared/i18n/fr';
import type { Properties, PropertyValue } from '@/vault-index/frontmatter';
import { colorOf } from '@/shared/ui/status-colors';

type Problem = { kind: 'conflict'; status: string } | { kind: 'gone' } | { kind: 'failed' };

interface TaskStatus {
  path: string;
  status: string;
  rawStatus: PropertyValue;
}

/** What the note holds as far as the select knows; `raw` is null once the note has no status, so a change expects none. */
interface Known {
  raw: PropertyValue | null;
  shown: string;
}

const HTTP_CONFLICT = 409;
const HTTP_NOT_FOUND = 404;

/**
 * A task's status, changed in place among the board's columns (ADR 0010). The change expects the
 * status as the note wrote it; when it changed on disk meanwhile, nothing is written and the
 * status found there is shown instead. The select is stamped in the colour of the status it
 * shows, which may not yet be the page's after a conflict (ADR 0016).
 */
export function StatusSelect({
  path,
  title,
  status,
  rawStatus,
  columns,
  colors,
}: TaskStatus & { title: string; columns: string[]; colors: Record<string, string> }) {
  const messages = useMessages();
  const { known, saving, problem, change } = useStatusChange({ path, status, rawStatus });
  const options = known.shown && !columns.includes(known.shown) ? [...columns, known.shown] : columns;
  return (
    <span className="inline-flex flex-col gap-1">
      <select
        aria-label={messages.pinned.statusOf(title)}
        className="field status-stamp w-auto cursor-pointer bg-card py-1 text-13"
        style={{ '--status': colorOf(colors, known.shown) } as CSSProperties}
        value={known.shown}
        disabled={saving}
        aria-busy={saving}
        onChange={(event) => change(event.target.value)}
      >
        {!known.shown && <option value="" />}
        {options.map((column) => (
          <option key={column} value={column}>
            {column}
          </option>
        ))}
      </select>
      {problem && (
        <span role="alert" className="max-w-[28em] text-13 text-stamp">
          {problemText(problem, messages)}
        </span>
      )}
    </span>
  );
}

/** Sends a status change and keeps what the note holds, from the page's data or from the last answer. */
function useStatusChange({ path, status, rawStatus }: TaskStatus) {
  const router = useRouter();
  const [known, setKnown] = useState<Known>({ raw: rawStatus, shown: status });
  const [seen, setSeen] = useState(rawStatus);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  if (!same(seen, rawStatus)) {
    // The page brought newer data (a refresh): it wins over what the select last heard, and a
    // notice about an older status no longer applies.
    setSeen(rawStatus);
    setKnown({ raw: rawStatus, shown: status });
    setProblem(null);
  }

  async function change(next: string) {
    if (next === known.shown) return;
    const previous = known;
    setKnown({ raw: next, shown: next });
    setSaving(true);
    setProblem(null);
    const response = await sendChange(path, next, previous.raw);
    setSaving(false);
    if (response?.ok) return router.refresh();
    if (response?.status !== HTTP_CONFLICT) {
      setKnown(previous);
      return setProblem(response?.status === HTTP_NOT_FOUND ? { kind: 'gone' } : { kind: 'failed' });
    }
    // No refresh: the answer already says what the disk holds, and a refresh could move the task
    // (out of the follow-ups, to another day) and its notice with it, as if the change had worked.
    const { properties } = (await response.json()) as { properties: Properties };
    setKnown({ raw: properties.status ?? null, shown: statusText(properties.status) });
    setProblem({ kind: 'conflict', status: statusText(properties.status) });
  }

  return { known, saving, problem, change };
}

function sendChange(path: string, status: string, expected: PropertyValue | null): Promise<Response | null> {
  return fetch('/api/tasks', {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path, set: { status }, expect: { status: expected } }),
  }).catch(() => null);
}

function problemText(problem: Problem, messages: Messages): string {
  if (problem.kind === 'conflict') return messages.pinned.conflict(problem.status);
  return problem.kind === 'gone' ? messages.pinned.gone : messages.pinned.failed;
}

/** A status as the board shows it: trimmed, a number as text. */
function statusText(value: PropertyValue | undefined): string {
  if (typeof value === 'number') return String(value);
  return typeof value === 'string' ? value.trim() : '';
}

function same(left: PropertyValue | null | undefined, right: PropertyValue | null | undefined): boolean {
  return JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
}
