'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { EditableBody } from '@/authoring/properties';
import type { Messages } from '@/shared/i18n/fr';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { Properties } from '@/vault-index/frontmatter';
import { NewTaskForm } from './NewTaskForm';
import type { CardView } from './projects-data';
import { HTTP_CONFLICT, HTTP_NOT_FOUND, HTTP_UNPROCESSABLE, refusal, sendJson } from './responses';
import { changesOf, fieldsOf, statusOf, type Field } from './task-fields';
import { editingFrom, TaskContent, type Content } from './TaskContent';
import { NewPropertyFieldset, PropertyFields, StatusField } from './task-property-fields';

type Saving =
  | { state: 'idle' }
  | { state: 'saving' }
  /** Written: the board reloads, and the panel starts again from the task as saved. */
  | { state: 'saved' }
  | { state: 'nothing' }
  | { state: 'failed'; message: string };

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
  const panel = useRef<HTMLElement>(null);
  return (
    <aside
      ref={panel}
      aria-label={copy.taskPanel(card.title)}
      className="paper sticky top-4 flex max-h-[calc(100vh-2rem)] flex-col overflow-y-auto border-t-8 border-t-accent"
    >
      <div className="flex flex-col gap-3 px-6 pt-4.5 pb-5.5">
        <PeekHeader card={card} closeHref={closeHref} />
        <TaskForm card={card} columns={columns} body={body} closeHref={closeHref} panel={panel}>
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

interface TaskFormProps {
  /** The panel the form sits in, where ⌘S belongs to it. */
  panel: React.RefObject<HTMLElement | null>;
  card: CardView;
  columns: string[];
  body: EditableBody | null;
  closeHref: string;
  children: React.ReactNode;
}

/** The task's fields and body, saved together by one button or ⌘S. */
function TaskForm({ panel, card, columns, body, closeHref, children }: TaskFormProps) {
  const form = useTaskForm(card, body);
  usePanelKeys({ panel, closeHref, dirty: form.dirty, save: form.save });
  const copy = useMessages().projects;
  useLeaveGuard(form.dirty ? copy.leaveUnsaved : null);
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
      <TaskContent
        body={body}
        content={form.content}
        saving={form.saving.state === 'saving'}
        onContent={form.setContent}
      >
        {children}
      </TaskContent>
      <TaskHistory history={Array.isArray(form.seen.history) ? form.seen.history.map(String) : []} />
      <SaveActions saving={form.saving} />
    </form>
  );
}

/** The code the server gives a body refused because it would read as properties. */
const BODY_READS_AS_PROPERTIES = 'body-reads-as-properties';

async function whyNotSaved(response: Response | null, copy: Messages['projects']): Promise<string> {
  const { code } = ((await response?.json().catch(() => null)) ?? {}) as { code?: string };
  if (code === BODY_READS_AS_PROPERTIES) return copy.bodyReadsAsProperties;
  return refusal(
    response?.status,
    { [HTTP_NOT_FOUND]: copy.taskGone, [HTTP_UNPROCESSABLE]: copy.unreadable },
    copy.saveFailed,
  );
}

/**
 * The panel's fields and body, and their save: only the properties that changed, against the values
 * the user saw, and the body when it was edited, against the version it was read at. A conflict shows
 * what changed as it is now; the board reloads after a save, and the form follows the task it sends.
 */
function useTaskForm(card: CardView, body: EditableBody | null) {
  const copy = useMessages().projects;
  const router = useRouter();
  const properties = usePropertyForm(card.properties);
  const [content, setContent] = useState<Content>({ mode: 'viewing' });
  const [saving, setSaving] = useState<Saving>({ state: 'idle' });
  const edited = editedBody(content);
  const { outcome } = properties;
  useFollowTask({ card, body }, { properties, edited, saving, setContent, setSaving });

  function showConflict(conflict: Conflict) {
    if ('properties' in conflict) {
      properties.show(conflict.properties);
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
    if (response?.ok) {
      setSaving({ state: 'saved' });
      return router.refresh();
    }
    if (response?.status !== HTTP_CONFLICT)
      return setSaving({ state: 'failed', message: await whyNotSaved(response, copy) });
    showConflict((await response.json().catch(() => ({ properties: {} }))) as Conflict);
    router.refresh();
  }

  const dirty = edited !== undefined || properties.changed;
  return { ...properties, content, setContent, saving, save, dirty };
}

/** The task's properties as the panel edits them, from the values the user saw. */
function usePropertyForm(initial: Properties) {
  const [seen, setSeen] = useState<Properties>(initial);
  const [status, setStatus] = useState(() => statusOf(initial));
  const [fields, setFields] = useState<Field[]>(() => fieldsOf(initial));
  const outcome = changesOf(fields, status, seen);
  /** Shows these properties as the ones the user sees, dropping what was typed in the fields. */
  function show(properties: Properties) {
    setSeen(properties);
    setFields(fieldsOf(properties));
    setStatus(statusOf(properties));
  }
  const changed = 'invalid' in outcome || outcome.changes !== null;
  return { seen, status, setStatus, fields, setFields, outcome, changed, show };
}

/**
 * The task as the server sends it again, once the board reloaded: after a save the form starts
 * again from it; otherwise only what the user is not editing follows it, so a conflict keeps the
 * text typed and its message, and a change made elsewhere shows.
 */
function useFollowTask(
  task: { card: CardView; body: EditableBody | null },
  form: {
    properties: ReturnType<typeof usePropertyForm>;
    edited: ReturnType<typeof editedBody>;
    saving: Saving;
    setContent: React.Dispatch<React.SetStateAction<Content>>;
    setSaving: (saving: Saving) => void;
  },
) {
  const revision = `${JSON.stringify(task.card.properties)}|${task.body?.version ?? ''}`;
  const [followed, setFollowed] = useState(revision);
  if (followed === revision) return;
  setFollowed(revision);
  if (form.saving.state === 'saved') {
    form.properties.show(task.card.properties);
    form.setContent({ mode: 'viewing' });
    return form.setSaving({ state: 'idle' });
  }
  if (!form.properties.changed) form.properties.show(task.card.properties);
  if (!form.edited) form.setContent((current) => untouchedContent(current, task.body));
}

/** An editor left untouched opens on the body as reloaded; a body shown rendered stays so. */
function untouchedContent(current: Content, body: EditableBody | null): Content {
  return current.mode === 'viewing' || !body ? { mode: 'viewing' } : editingFrom(body);
}

/** The body to send, when the user changed it since it was read. */
function editedBody(content: Content): { text: string; version: string } | undefined {
  if (content.mode !== 'editing' || content.text === content.base) return undefined;
  return { text: content.text, version: content.version };
}

/** Where Escape belongs to something else: a field it may clear, a dialog it closes, the body's editor. */
const KEEPS_ESCAPE = 'input, textarea, select, dialog, [contenteditable="true"]';

/** ⌘S typed in the panel saves it; Escape closes it, after asking when that would drop changes not saved yet. */
function usePanelKeys({
  panel,
  closeHref,
  dirty,
  save,
}: {
  panel: React.RefObject<HTMLElement | null>;
  closeHref: string;
  dirty: boolean;
  save: () => Promise<void>;
}) {
  const question = useMessages().projects.leaveUnsaved;
  const router = useRouter();
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const inPanel = event.target instanceof Node && panel.current?.contains(event.target);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's' && inPanel) {
        event.preventDefault();
        void save();
      } else if (event.key === 'Escape' && !event.defaultPrevented && !keepsEscape(event.target)) {
        if (!dirty || window.confirm(question)) router.push(closeHref, { scroll: false });
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panel, closeHref, dirty, question, router, save]);
}

/**
 * The question asked before leaving changes not saved yet, null when there are none: a link that
 * would leave them (another card, the close button, a tab) asks it first, and closing or reloading
 * the page asks the browser's own.
 */
function useLeaveGuard(question: string | null) {
  useEffect(() => {
    if (question === null) return;
    const asked = question;
    function onClick(event: MouseEvent) {
      if (!leavesPage(event) || window.confirm(asked)) return;
      event.preventDefault();
      event.stopPropagation();
    }
    function onUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    document.addEventListener('click', onClick, true);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [question]);
}

/** A plain click on a link that opens in this tab. */
function leavesPage(event: MouseEvent): boolean {
  const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
  if (!link || link.getAttribute('target') === '_blank') return false;
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

const keepsEscape = (target: EventTarget | null) => target instanceof Element && target.closest(KEEPS_ESCAPE) !== null;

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
