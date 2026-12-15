import { useState, type CSSProperties } from 'react';
import { colorOf } from './colors';
import { useMessages, usePlugin } from './context';
import type { Messages } from './i18n/fr';
import type { Answer, Kasten } from './kasten';
import type { Properties, PropertyValue } from './vault-types';

type Problem = { kind: 'conflict'; status: string } | { kind: 'gone' } | { kind: 'failed' };

interface TaskStatus {
  path: string;
  status: string;
  rawStatus: PropertyValue;
}

/** `raw` is null once the note has no status, so a change expects none. */
interface Known {
  raw: PropertyValue | null;
  shown: string;
}

const HTTP_OK = 200;
const HTTP_CONFLICT = 409;
const HTTP_NOT_FOUND = 404;

/**
 * The change expects the status as the note wrote it (ADR 0010); when it changed on disk meanwhile,
 * nothing is written and the status found there is shown instead. The stamp takes the colour of the
 * status it shows, which may not yet be the page's after a conflict (ADR 0016).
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

function useStatusChange({ path, status, rawStatus }: TaskStatus) {
  const { kasten, reload } = usePlugin();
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
    const response = await sendChange(kasten, { path, status: next, expected: previous.raw });
    setSaving(false);
    if (response.status === HTTP_OK) return reload();
    const properties = conflictProperties(response);
    if (!properties) {
      setKnown(previous);
      return setProblem(response.status === HTTP_NOT_FOUND ? { kind: 'gone' } : { kind: 'failed' });
    }
    // No refresh: the answer already says what the disk holds, and a refresh could move the task
    // (out of the follow-ups, to another day) and its notice with it, as if the change had worked.
    setKnown({ raw: properties.status ?? null, shown: statusText(properties.status) });
    setProblem({ kind: 'conflict', status: statusText(properties.status) });
  }

  return { known, saving, problem, change };
}

/** Kasten's port answers a write the server never got with a 503 (ADR 0031), read here as a failure. */
function sendChange(
  kasten: Kasten,
  { path, status, expected }: { path: string; status: string; expected: PropertyValue | null },
) {
  return kasten.request({ type: 'setProperties', path, set: { status }, expect: { status: expected } });
}

/**
 * The properties the note holds now, from a 409 that carries them. A note rewritten again during the
 * write also answers 409, with no properties: nothing was written, and it reads as a failure.
 */
function conflictProperties(response: Answer): Properties | null {
  if (response.status !== HTTP_CONFLICT) return null;
  const body = response.body as { properties?: unknown } | null;
  return typeof body?.properties === 'object' && body.properties !== null ? (body.properties as Properties) : null;
}

function problemText(problem: Problem, messages: Messages): string {
  if (problem.kind === 'conflict') return messages.pinned.conflict(problem.status);
  return problem.kind === 'gone' ? messages.pinned.gone : messages.pinned.failed;
}

function statusText(value: PropertyValue | undefined): string {
  if (typeof value === 'number') return String(value);
  return typeof value === 'string' ? value.trim() : '';
}

function same(left: PropertyValue | null | undefined, right: PropertyValue | null | undefined): boolean {
  return JSON.stringify(left ?? null) === JSON.stringify(right ?? null);
}
