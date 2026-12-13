'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Messages } from '@/shared/i18n/fr';
import { useMessages } from '@/shared/i18n/I18nProvider';
import { valueAt, withoutNewEmptyObjects, withValueAt, type ConfigIssue, type RawConfig } from './config-fields';

const HTTP_FORBIDDEN = 403;
const HTTP_CONFLICT = 409;
const HTTP_UNPROCESSABLE = 422;

export type Outcome =
  | { state: 'idle' }
  | { state: 'saving' }
  | { state: 'saved' }
  | { state: 'conflict' }
  | { state: 'failed'; message: string };

interface Saved {
  config: RawConfig;
  version: string;
}

/** What a save answered, read into what the form shows next. */
interface Answer {
  outcome: Outcome;
  issues: ConfigIssue[];
  saved?: Saved & { restartNeeded: boolean };
}

/**
 * The config being edited, saved whole against the Version it was read at (ADR 0018). A save that
 * conflicts or is refused keeps the edits; one that passes becomes what the edits are compared with,
 * and what was typed while it was on its way stays, still to be saved.
 */
export function useSettingsForm(initial: Saved & { restartNeeded: boolean }) {
  const copy = useMessages().settings;
  const router = useRouter();
  const edits = useEdits(initial.config);
  const [saved, setSaved] = useState(initial);
  const [issues, setIssues] = useState<ConfigIssue[]>([]);
  const [outcome, setOutcome] = useState<Outcome>({ state: 'idle' });
  const outgoing = withoutNewEmptyObjects(edits.outgoing, saved.config, modeBlock(edits.outgoing));

  function change(key: string, value: unknown) {
    edits.change(key, value);
    if (outcome.state === 'saved') setOutcome({ state: 'idle' });
  }

  async function save() {
    setOutcome({ state: 'saving' });
    const answer = await sendSettings(outgoing, saved.version, copy);
    setOutcome(answer.outcome);
    setIssues(answer.issues);
    if (answer.saved) {
      setSaved(answer.saved);
      router.refresh();
    }
  }

  async function reload() {
    const sheet = await readSettings();
    if (!sheet) return setOutcome({ state: 'failed', message: copy.failed });
    edits.reset(sheet.config);
    setSaved(sheet);
    setIssues([]);
    setOutcome({ state: 'idle' });
  }

  const dirty = JSON.stringify(outgoing) !== JSON.stringify(saved.config);
  const canSave = dirty && edits.jsonValid && outcome.state !== 'saving';
  return { edits, change, save, reload, canSave, issues, outcome, restartNeeded: saved.restartNeeded };
}

/** The block the archivist's default mode needs to load, kept even empty: it holds that mode's defaults. */
function modeBlock(config: RawConfig): string[] {
  const mode = valueAt(config, 'archivist.defaultMode');
  return mode === 'local' || mode === 'claude' ? [`archivist.${mode}`] : [];
}

/**
 * The config as typed. A key the user empties holds null while the page is open, so typing again
 * puts the value back in its place; `outgoing` is the config to save, without those keys. The JSON
 * field keeps its own text, so it says itself whether that text is an object; `generation` changes
 * when the form starts again from the disk, so fields that keep their own text start again too.
 */
function useEdits(initial: RawConfig) {
  const [config, setConfig] = useState(initial);
  const [cleared, setCleared] = useState<string[]>([]);
  const [jsonValid, setJsonValid] = useState(true);
  const [generation, setGeneration] = useState(0);
  return {
    config,
    outgoing: withoutCleared(config, cleared),
    jsonValid,
    setJsonValid,
    generation,
    change(key: string, value: unknown) {
      setConfig((current) => withValueAt(current, key, value ?? null));
      setCleared((keys) => [...keys.filter((other) => other !== key), ...(value === undefined ? [key] : [])]);
    },
    reset(next: RawConfig) {
      setConfig(next);
      setCleared([]);
      setJsonValid(true);
      setGeneration((current) => current + 1);
    },
  };
}

/** The config without the keys the user emptied. */
const withoutCleared = (config: RawConfig, cleared: string[]) =>
  cleared.reduce(
    (current, key) => (valueAt(current, key) === null ? withValueAt(current, key, undefined) : current),
    config,
  );

async function sendSettings(config: RawConfig, version: string, copy: Messages['settings']): Promise<Answer> {
  const response = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ config, version }),
  }).catch(() => null);
  const body = ((await response?.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if (response?.ok) {
    const saved = { config, version: String(body.version), restartNeeded: body.restartNeeded === true };
    return { outcome: { state: 'saved' }, issues: [], saved };
  }
  if (response?.status === HTTP_CONFLICT) return { outcome: { state: 'conflict' }, issues: [] };
  if (response?.status === HTTP_UNPROCESSABLE && Array.isArray(body.issues))
    return { outcome: { state: 'failed', message: copy.invalid }, issues: body.issues as ConfigIssue[] };
  if (response?.status === HTTP_FORBIDDEN && typeof body.key === 'string')
    return { outcome: { state: 'failed', message: copy.locked(body.key) }, issues: [] };
  return { outcome: { state: 'failed', message: copy.failed }, issues: [] };
}

/** The config as the disk holds it now, or null when it could not be read. */
async function readSettings(): Promise<(Saved & { restartNeeded: boolean }) | null> {
  const response = await fetch('/api/settings').catch(() => null);
  if (!response?.ok) return null;
  const body = (await response.json()) as Saved & { restartNeeded: boolean };
  return { config: body.config, version: body.version, restartNeeded: body.restartNeeded };
}
