'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { EditableBody } from '@/authoring/properties';
import type { Messages } from '@/shared/i18n/fr';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { Properties } from '@/vault-index/frontmatter';
import { HTTP_CONFLICT, HTTP_NOT_FOUND, HTTP_UNPROCESSABLE, refusal, sendJson } from './responses';
import { changesOf, fieldsOf, statusOf, type Field } from './task-fields';
import { editingFrom, type Content } from './TaskContent';

export interface PanelSubject {
  path: string;
  properties: Properties;
}

export interface PanelPlace {
  /** ⌘S belongs to the form only inside it. */
  panel: React.RefObject<HTMLElement | null>;
  closeHref: string;
  gone: string;
}

export type Saving =
  | { state: 'idle' }
  | { state: 'saving' }
  /** Written: the board reloads, and the panel starts again from the task as saved. */
  | { state: 'saved' }
  | { state: 'nothing' }
  | { state: 'failed'; message: string };

/** A conflict carries what changed meanwhile, as it is now. */
type Conflict = { properties: Properties } | { body: string; bodyVersion: string };

/** A panel's form (ADR 0015). */
export function usePanelForm(subject: PanelSubject, body: EditableBody | null, place: PanelPlace) {
  const question = useMessages().projects.leaveUnsaved;
  const form = useSaveForm(subject, body, place.gone);
  usePanelKeys({ panel: place.panel, closeHref: place.closeHref, dirty: form.dirty, save: form.save });
  useLeaveGuard(form.dirty ? question : null);
  return form;
}

/** The server refuses a body that would read as properties. */
const BODY_READS_AS_PROPERTIES = 'body-reads-as-properties';

async function whyNotSaved(response: Response | null, copy: Messages['projects'], gone: string): Promise<string> {
  const { code } = ((await response?.json().catch(() => null)) ?? {}) as { code?: string };
  if (code === BODY_READS_AS_PROPERTIES) return copy.bodyReadsAsProperties;
  return refusal(response?.status, { [HTTP_NOT_FOUND]: gone, [HTTP_UNPROCESSABLE]: copy.unreadable }, copy.saveFailed);
}

/**
 * The panel's fields and body, and their save: only the properties that changed, against the values
 * the user saw, and the body when it was edited, against the version it was read at (ADR 0015). A
 * conflict shows what changed as it is now; the board reloads after a save, and the form follows the
 * note it sends.
 */
function useSaveForm(subject: PanelSubject, body: EditableBody | null, gone: string) {
  const copy = useMessages().projects;
  const router = useRouter();
  const properties = usePropertyForm(subject.properties);
  const [content, setContent] = useState<Content>({ mode: 'viewing' });
  const [saving, setSaving] = useState<Saving>({ state: 'idle' });
  const edited = editedBody(content);
  const { outcome } = properties;
  useFollowSubject({ subject, body }, { properties, edited, saving, setContent, setSaving });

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
    const request = { path: subject.path, set: {}, expect: {}, ...outcome.changes, ...(edited && { body: edited }) };
    const response = await sendJson('/api/tasks', 'PATCH', request);
    if (response?.ok) {
      setSaving({ state: 'saved' });
      return router.refresh();
    }
    if (response?.status !== HTTP_CONFLICT)
      return setSaving({ state: 'failed', message: await whyNotSaved(response, copy, gone) });
    showConflict((await response.json().catch(() => ({ properties: {} }))) as Conflict);
    router.refresh();
  }

  const dirty = edited !== undefined || properties.changed;
  return { ...properties, content, setContent, saving, save, dirty };
}

function usePropertyForm(initial: Properties) {
  const [seen, setSeen] = useState<Properties>(initial);
  const [status, setStatus] = useState(() => statusOf(initial));
  const [fields, setFields] = useState<Field[]>(() => fieldsOf(initial));
  const outcome = changesOf(fields, status, seen);
  function show(properties: Properties) {
    setSeen(properties);
    setFields(fieldsOf(properties));
    setStatus(statusOf(properties));
  }
  const changed = 'invalid' in outcome || outcome.changes !== null;
  /** The status, shown apart, does not count. */
  const fieldsChanged = JSON.stringify(fields) !== JSON.stringify(fieldsOf(seen));
  return { seen, status, setStatus, fields, setFields, outcome, changed, fieldsChanged, show };
}

/**
 * The note as the server sends it again, once the board reloaded: after a save the form starts
 * again from it; otherwise only what the user is not editing follows it, so a conflict keeps the
 * text typed and its message, and a change made elsewhere shows.
 */
function useFollowSubject(
  task: { subject: PanelSubject; body: EditableBody | null },
  form: {
    properties: ReturnType<typeof usePropertyForm>;
    edited: ReturnType<typeof editedBody>;
    saving: Saving;
    setContent: React.Dispatch<React.SetStateAction<Content>>;
    setSaving: (saving: Saving) => void;
  },
) {
  const revision = `${JSON.stringify(task.subject.properties)}|${task.body?.version ?? ''}`;
  const [followed, setFollowed] = useState(revision);
  if (followed === revision) return;
  setFollowed(revision);
  if (form.saving.state === 'saved') {
    form.properties.show(task.subject.properties);
    form.setContent({ mode: 'viewing' });
    return form.setSaving({ state: 'idle' });
  }
  if (!form.properties.changed) form.properties.show(task.subject.properties);
  if (!form.edited) form.setContent((current) => untouchedContent(current, task.body));
}

function untouchedContent(current: Content, body: EditableBody | null): Content {
  return current.mode === 'viewing' || !body ? { mode: 'viewing' } : editingFrom(body);
}

function editedBody(content: Content): { text: string; version: string } | undefined {
  if (content.mode !== 'editing' || content.text === content.base) return undefined;
  return { text: content.text, version: content.version };
}

/** Where Escape belongs to something else: a field it may clear, a dialog it closes, the body's editor. */
const KEEPS_ESCAPE = 'input, textarea, select, dialog, [contenteditable="true"]';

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

function leavesPage(event: MouseEvent): boolean {
  const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
  if (!link || link.getAttribute('target') === '_blank') return false;
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

const keepsEscape = (target: EventTarget | null) => target instanceof Element && target.closest(KEEPS_ESCAPE) !== null;
