'use client';

import { useState } from 'react';
import type { DateNotation } from '@/shared/dates';
import type { SharedMessages } from '@/shared/i18n/shared-messages';
import { useSharedMessages } from '@/shared/i18n/I18nProvider';
import type { Properties } from '@/vault-index/frontmatter';
import { useLeaveGuard, usePanelKeys, type PanelPlace } from './panel-keys';
import { draftOf, editedBody, type PanelText, type TextDraft } from './panel-text';
import { useProjectsHost, type SaveConflict } from './projects-host';
import { changesOf, fieldsOf, statusOf, type Field } from './task-fields';

export interface PanelSubject {
  path: string;
  properties: Properties;
}

export type Saving =
  | { state: 'idle' }
  | { state: 'saving' }
  /** Written, and the note given again: the panel starts over from it. */
  | { state: 'saved' }
  | { state: 'nothing' }
  | { state: 'failed'; message: string };

interface PanelFormOptions {
  panel: React.RefObject<HTMLElement | null>;
  place: PanelPlace;
  /** Said when the note is no longer there. */
  gone: string;
}

/** A panel's form (ADR 0015). */
export function usePanelForm(subject: PanelSubject, text: PanelText | null, { panel, place, gone }: PanelFormOptions) {
  const form = useSaveForm(subject, text, gone);
  usePanelKeys({ panel, place, unsaved: form.unsaved, save: form.save });
  useLeaveGuard({ panel, unsaved: form.unsaved });
  return form;
}

const whyNotSaved = (copy: SharedMessages['projects'], gone: string) => ({
  gone,
  unreadable: copy.unreadable,
  'body-reads-as-properties': copy.bodyReadsAsProperties,
  failed: copy.saveFailed,
});

/**
 * The panel's fields and text, and their save: only the properties that changed, against the values
 * the user saw, and the text when it was edited, against the version it was read at (ADR 0015). A
 * conflict shows what changed as it is now.
 */
function useSaveForm(subject: PanelSubject, text: PanelText | null, gone: string) {
  const copy = useSharedMessages().projects;
  const { actions, dateNotation } = useProjectsHost();
  const properties = usePropertyForm(subject.properties, dateNotation);
  const [draft, setDraft] = useState<TextDraft | null>(null);
  const [saving, setSaving] = useState<Saving>({ state: 'idle' });
  const edited = editedBody(draft);
  const { outcome } = properties;
  useFollowSubject({ subject, text }, { properties, edited, saving, setDraft, setSaving });

  function showConflict(now: SaveConflict) {
    if ('properties' in now) {
      properties.show(now.properties);
      return setSaving({ state: 'failed', message: copy.taskConflict });
    }
    const disk = { body: now.body, version: now.bodyVersion };
    setDraft((current) => current && { ...current, disk });
    setSaving({ state: 'idle' });
  }

  async function save() {
    if (saving.state === 'saving') return;
    if ('invalid' in outcome) return setSaving({ state: 'failed', message: copy.invalidValue(outcome.invalid) });
    if (!outcome.changes && !edited) return setSaving({ state: 'nothing' });
    setSaving({ state: 'saving' });
    const changes = { set: {}, expect: {}, ...outcome.changes, ...(edited && { body: edited }) };
    const answer = await actions.saveNote({ path: subject.path, ...changes });
    if (answer.ok) return setSaving({ state: 'saved' });
    if (answer.refused === 'conflict') return showConflict(answer.now);
    setSaving({ state: 'failed', message: whyNotSaved(copy, gone)[answer.refused] });
  }

  const unsaved = edited !== undefined || properties.changed;
  return { ...properties, draft, setDraft, saving, save, unsaved };
}

function usePropertyForm(initial: Properties, dates: DateNotation) {
  const [seen, setSeen] = useState<Properties>(initial);
  const [status, setStatus] = useState(() => statusOf(initial));
  const [fields, setFields] = useState<Field[]>(() => fieldsOf(initial, dates));
  const outcome = changesOf(fields, status, seen);
  function show(properties: Properties) {
    setSeen(properties);
    setFields(fieldsOf(properties, dates));
    setStatus(statusOf(properties));
  }
  const changed = 'invalid' in outcome || outcome.changes !== null;
  /** The status, shown apart, does not count. */
  const fieldsChanged = JSON.stringify(fields) !== JSON.stringify(fieldsOf(seen, dates));
  return { seen, status, setStatus, fields, setFields, outcome, changed, fieldsChanged, show };
}

/**
 * The note as it is given again: after a save the form starts over from it; otherwise only what the
 * user is not editing follows it, so a conflict keeps the text typed and its message, and a change
 * made elsewhere shows.
 */
function useFollowSubject(
  note: { subject: PanelSubject; text: PanelText | null },
  form: {
    properties: ReturnType<typeof usePropertyForm>;
    edited: ReturnType<typeof editedBody>;
    saving: Saving;
    setDraft: React.Dispatch<React.SetStateAction<TextDraft | null>>;
    setSaving: (saving: Saving) => void;
  },
) {
  const body = note.text?.editable;
  const revision = `${JSON.stringify(note.subject.properties)}|${body?.version ?? ''}`;
  const [followed, setFollowed] = useState(revision);
  const saved = form.saving.state === 'saved';
  if (followed === revision && !saved) return;
  setFollowed(revision);
  if (saved) {
    form.setSaving({ state: 'idle' });
    form.setDraft(null);
  } else if (!form.edited) form.setDraft((current) => current && (body ? draftOf(body) : null));
  if (saved || !form.properties.changed) form.properties.show(note.subject.properties);
}
