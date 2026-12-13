'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { MissingVault } from '@/settings/vault-folder';
import { useMessages } from '@/shared/i18n/I18nProvider';
import type { Messages } from '@/shared/i18n/fr';
import { MAX_FOLDER_PATH_LENGTH } from '@/shared/limits';

/** Why the server did not open the folder, as `/api/vault` names it, or `network` when it did not answer. */
type Problem =
  | 'not-absolute'
  | 'not-found'
  | 'not-a-folder'
  | 'not-a-vault'
  | 'no-config'
  | 'no-vault-dir'
  | 'already-open'
  | 'config-changed'
  | 'invalid-config'
  | 'index-failed'
  | 'failed'
  | 'network';

type Sending =
  | { state: 'idle' }
  | { state: 'sending' }
  | { state: 'opened' }
  | { state: 'refused'; problem: Problem; detail: string | null };

type Copy = Messages['vaultSetup'];

const FIELD_ID = 'vault-dir';
const HINT_ID = 'vault-dir-hint';
const ERROR_ID = 'vault-dir-error';

/**
 * The dialog every page shows while no vault is open (ADR 0023): it asks for the vault folder and
 * cannot be dismissed, neither by Escape nor by a click outside, until the server has opened one.
 */
export function VaultSetupDialog({ reason, vaultDir, version, configPath }: MissingVault) {
  const copy = useMessages().vaultSetup;
  const [folder, setFolder] = useState(vaultDir ?? '');
  const { dialog, field, keepOpen, letClose } = useUndismissableDialog();
  const { sending, send } = useOpenVault(version, letClose);
  const busy = sending.state === 'sending' || sending.state === 'opened';
  const refused = sending.state === 'refused' ? sending : null;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!busy) void send(folder);
  }

  return (
    <dialog
      ref={dialog}
      closedby="none"
      onCancel={(event) => event.preventDefault()}
      onClose={keepOpen}
      className="dialog mt-[12vh] border-t-8 border-t-accent"
      aria-labelledby="vault-setup-title"
      aria-describedby="vault-setup-reason"
    >
      <form className="flex flex-col gap-2 px-6 pt-4.5 pb-5.5" onSubmit={submit}>
        <Heading copy={copy} reason={reasonText(copy, { reason, vaultDir, configPath })} />
        <FolderField copy={copy} field={field} folder={folder} onChange={setFolder} invalid={refused !== null} />
        {refused && <Refusal copy={copy} problem={refused.problem} detail={refused.detail} />}
        <div className="mt-2.5 flex">
          <button type="submit" className="btn btn-primary" disabled={busy || !folder.trim()}>
            {busy ? copy.opening : copy.open}
          </button>
        </div>
      </form>
    </dialog>
  );
}

/**
 * Opens the dialog as a modal, the field focused, and opens it again whenever something closes it (a
 * browser may still close a modal on a second Escape), until `letClose` once the vault is open.
 */
function useUndismissableDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const closable = useRef(false);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    field.current?.focus();
  }, []);
  const keepOpen = () => {
    if (!closable.current && dialog.current && !dialog.current.open) dialog.current.showModal();
  };
  const letClose = () => {
    closable.current = true;
  };
  return { dialog, field, keepOpen, letClose };
}

/** Sends the folder to the server; the page reloads once the vault is open, or when the config changed. */
function useOpenVault(version: string | null, onOpened: () => void) {
  const router = useRouter();
  const [sending, setSending] = useState<Sending>({ state: 'idle' });
  async function send(folder: string) {
    setSending({ state: 'sending' });
    const outcome = await sendFolder(folder, version);
    if (outcome.state === 'opened') onOpened();
    setSending(outcome);
    if (outcome.state === 'opened' || (outcome.state === 'refused' && reloads(outcome.problem))) router.refresh();
  }
  return { sending, send };
}

function Heading({ copy, reason }: { copy: Copy; reason: string }) {
  return (
    <>
      <div className="eyebrow font-grotesk text-12 tracking-widest">{copy.label}</div>
      <h2 id="vault-setup-title" className="font-grotesk text-28 leading-tight font-bold">
        {copy.title}
      </h2>
      <p id="vault-setup-reason" className="text-14 leading-snug break-words">
        {reason}
      </p>
    </>
  );
}

function FolderField({
  copy,
  field,
  folder,
  onChange,
  invalid,
}: {
  copy: Copy;
  field: RefObject<HTMLInputElement | null>;
  folder: string;
  onChange: (folder: string) => void;
  invalid: boolean;
}) {
  return (
    <>
      <label className="mt-2 text-13 text-muted" htmlFor={FIELD_ID}>
        {copy.field}
      </label>
      <input
        ref={field}
        id={FIELD_ID}
        className="field font-code text-14"
        maxLength={MAX_FOLDER_PATH_LENGTH}
        value={folder}
        onChange={(event) => onChange(event.target.value)}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${HINT_ID} ${ERROR_ID}` : HINT_ID}
      />
      <p id={HINT_ID} className="text-13 leading-snug text-muted">
        {copy.hint}
      </p>
    </>
  );
}

function Refusal({ copy, problem, detail }: { copy: Copy; problem: Problem; detail: string | null }) {
  return (
    <div id={ERROR_ID} role="alert" className="text-14 leading-snug text-stamp">
      <p>{copy.problems[PROBLEM_KEYS[problem]]}</p>
      {detail && <pre className="mt-1 font-code text-13 whitespace-pre-wrap">{detail}</pre>}
    </div>
  );
}

async function sendFolder(folder: string, version: string | null): Promise<Sending> {
  const response = await fetch('/api/vault', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ vaultDir: folder, version }),
  }).catch(() => null);
  if (!response) return { state: 'refused', problem: 'network', detail: null };
  if (response.ok) return { state: 'opened' };
  const body = (await response.json().catch(() => ({}))) as { problem?: Problem; error?: string };
  const problem = body.problem && body.problem in PROBLEM_KEYS ? body.problem : 'failed';
  return { state: 'refused', problem, detail: body.error ?? null };
}

/** Refusals the page reloads after: the config it was shown with is no longer the one on disk. */
const reloads = (problem: Problem) => problem === 'config-changed' || problem === 'already-open';

function reasonText(copy: Copy, { reason, vaultDir, configPath }: Omit<MissingVault, 'version'>): string {
  if (reason === 'no-config') return copy.noConfig(configPath);
  if (reason === 'no-vault-dir' || vaultDir === null) return copy.noVaultDir(configPath);
  return reason === 'not-a-folder' ? copy.notAFolder(vaultDir) : copy.notFound(vaultDir);
}

const PROBLEM_KEYS = {
  'not-absolute': 'notAbsolute',
  'not-found': 'notFound',
  'no-config': 'notFound',
  'no-vault-dir': 'notFound',
  'not-a-folder': 'notAFolder',
  'not-a-vault': 'notAVault',
  'already-open': 'alreadyOpen',
  'config-changed': 'configChanged',
  'invalid-config': 'invalidConfig',
  'index-failed': 'indexFailed',
  failed: 'failed',
  network: 'network',
} as const satisfies Record<Problem, keyof Copy['problems']>;
