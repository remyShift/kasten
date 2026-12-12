'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { EditableBody } from '@/authoring/properties';
import type { Messages } from '@/shared/i18n/fr';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { Properties } from '@/vault-index/frontmatter';
import { NewTaskForm } from './NewTaskForm';
import type { CardView } from './projects-data';
import { HTTP_CONFLICT, HTTP_NOT_FOUND, HTTP_UNPROCESSABLE, refusal, sendJson } from './responses';
import { changesOf, fieldsOf, statusOf, type Field } from './task-fields';
import { TaskContent, type Content } from './TaskContent';
import { NewPropertyFieldset, PropertyFields, StatusField } from './task-property-fields';

type Saving = { state: 'idle' } | { state: 'saving' } | { state: 'nothing' } | { state: 'failed'; message: string };

/** What a refused save answers when the note changed meanwhile: its properties, or its body, as they are now. */
type Conflict = { properties: Properties } | { body: string; bodyVersion: string };

/**
 * A task beside its board (ADR 0015): its status, its properties to edit, add or remove, its body to
 * read or edit, its history and a new sub-task. One save writes the properties and the body together.
 */
export function TaskPeek({
  project,
  card,
  columns,
  body,
  closeHref,
  children,
}: {
  project: string;
  card: CardView;
  columns: string[];
  body: EditableBody | null;
  closeHref: string;
  /** The body rendered on the server. */
  children: React.ReactNode;
}) {
  const copy = useMessages().projects;
  return (
    <aside
      aria-label={copy.taskPanel(card.title)}
      className="paper sticky top-4 flex max-h-[calc(100vh-2rem)] flex-col overflow-y-auto border-t-8 border-t-accent"
    >
      <div className="flex flex-col gap-3 px-6 pt-4.5 pb-5.5">
        <PeekHeader card={card} closeHref={closeHref} />
        <TaskForm card={card} columns={columns} body={body} closeHref={closeHref}>
          {children}
        </TaskForm>
        <NewTaskForm
          project={project}
          status={card.status}
          parent={card.path}
          openLabel={copy.addSubtask}
          fieldLabel={copy.subtaskTitle}
        />
      </div>
    </aside>
  );
}

/** The task's fields and body, saved together by one button or ⌘S. */
function TaskForm({
  card,
  columns,
  body,
  closeHref,
  children,
}: {
  card: CardView;
  columns: string[];
  body: EditableBody | null;
  closeHref: string;
  children: React.ReactNode;
}) {
  const form = useTaskForm(card);
  usePanelKeys({ closeHref, dirty: form.dirty, save: form.save });
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void form.save();
      }}
    >
      <StatusField status={form.status} columns={columns} onChange={form.setStatus} />
      <PropertyFields fields={form.fields} onChange={form.setFields} />
      <NewPropertyFieldset
        taken={form.fields.map((field) => field.key)}
        onAdd={(field) => form.setFields([...form.fields, field])}
      />
      <TaskContent body={body} content={form.content} onContent={form.setContent}>
        {children}
      </TaskContent>
      <TaskHistory history={Array.isArray(form.seen.history) ? form.seen.history.map(String) : []} />
      <SaveActions saving={form.saving} />
    </form>
  );
}

const whyNotSaved = (status: number | undefined, copy: Messages['projects']) =>
  refusal(status, { [HTTP_NOT_FOUND]: copy.taskGone, [HTTP_UNPROCESSABLE]: copy.unreadable }, copy.saveFailed);

/**
 * The panel's fields and body, and their save: only the properties that changed, against the values
 * the user saw, and the body when it was edited, against the version it was read at. A conflict shows
 * what changed as it is now; the board reloads after a save and the panel opens again from it.
 */
function useTaskForm(card: CardView) {
  const copy = useMessages().projects;
  const router = useRouter();
  const [seen, setSeen] = useState<Properties>(card.properties);
  const [status, setStatus] = useState(card.status);
  const [fields, setFields] = useState<Field[]>(() => fieldsOf(card.properties));
  const [content, setContent] = useState<Content>({ mode: 'viewing' });
  const [saving, setSaving] = useState<Saving>({ state: 'idle' });
  const outcome = changesOf(fields, status, seen);
  const edited = editedBody(content);
  const dirty = edited !== undefined || ('changes' in outcome && outcome.changes !== null) || 'invalid' in outcome;

  function showConflict(conflict: Conflict) {
    if ('properties' in conflict) {
      setSeen(conflict.properties);
      setFields(fieldsOf(conflict.properties));
      setStatus(statusOf(conflict.properties));
      return setSaving({ state: 'failed', message: copy.taskConflict });
    }
    const disk = { body: conflict.body, version: conflict.bodyVersion };
    setContent((current) => (current.mode === 'editing' ? { ...current, disk } : current));
    setSaving({ state: 'idle' });
  }

  async function save() {
    if (saving.state === 'saving') return;
    if ('invalid' in outcome) return setSaving({ state: 'failed', message: copy.invalidValue(outcome.invalid) });
    if (!outcome.changes && !edited) return setSaving({ state: 'nothing' });
    setSaving({ state: 'saving' });
    const request = { path: card.path, set: {}, expect: {}, ...outcome.changes, ...(edited && { body: edited }) };
    const response = await sendJson('/api/tasks', 'PATCH', request);
    if (response?.ok) return router.refresh();
    if (response?.status !== HTTP_CONFLICT)
      return setSaving({ state: 'failed', message: whyNotSaved(response?.status, copy) });
    showConflict((await response.json().catch(() => ({ properties: {} }))) as Conflict);
    router.refresh();
  }

  return { seen, status, setStatus, fields, setFields, content, setContent, saving, save, dirty };
}

/** The body to send, when the user changed it since it was read. */
function editedBody(content: Content): { text: string; version: string } | undefined {
  if (content.mode !== 'editing' || content.text === content.base) return undefined;
  return { text: content.text, version: content.version };
}

/** ⌘S saves the panel; Escape closes it, unless that would drop changes not saved yet. */
function usePanelKeys({ closeHref, dirty, save }: { closeHref: string; dirty: boolean; save: () => Promise<void> }) {
  const router = useRouter();
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void save();
      } else if (event.key === 'Escape' && !dirty) {
        router.push(closeHref, { scroll: false });
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeHref, dirty, router, save]);
}

function PeekHeader({ card, closeHref }: { card: CardView; closeHref: string }) {
  const copy = useMessages().projects;
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        {card.parent && <p className="text-12 text-muted">{copy.subtaskOf(card.parent.title)}</p>}
        <h2 className="font-grotesk text-22 font-bold wrap-anywhere">{card.title}</h2>
        <Link href={card.href} className="text-14">
          {copy.openNote}
        </Link>
      </div>
      <Link href={closeHref} scroll={false} className="btn btn-sm flex-none px-2.5" aria-label={copy.closePanel}>
        ✕
      </Link>
    </div>
  );
}

function TaskHistory({ history }: { history: string[] }) {
  const copy = useMessages().projects;
  if (history.length === 0) return null;
  return (
    <section>
      <h3 className="eyebrow">{copy.history}</h3>
      <ol className="mt-1.5 flex flex-col gap-0.5 font-typewriter text-13 text-muted">
        {history.map((entry, index) => (
          <li key={index}>{entry}</li>
        ))}
      </ol>
    </section>
  );
}

function SaveActions({ saving }: { saving: Saving }) {
  const copy = useMessages().projects;
  return (
    <>
      {saving.state === 'nothing' && (
        <p role="status" className="text-14">
          {copy.nothingToSave}
        </p>
      )}
      {saving.state === 'failed' && (
        <p role="alert" className="text-14">
          {saving.message}
        </p>
      )}
      <div className="flex items-center gap-2.5">
        <button type="submit" className="btn btn-primary" disabled={saving.state === 'saving'}>
          {saving.state === 'saving' ? copy.saving : copy.save}
        </button>
        <span className="text-13 text-muted">{copy.saveShortcut}</span>
      </div>
    </>
  );
}
