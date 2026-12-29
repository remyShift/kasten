import { z } from 'zod';
import { bodyVersion } from '@/authoring/body-version';
import type { PropertyChanges } from '@/authoring/properties';
import { siteVault } from '@/authoring/site-vault';
import { NoteConflictError } from '@/authoring/writer';
import type { VaultSettings } from '@/settings/settings';
import { MAX_NOTE_LENGTH, MAX_TITLE_LENGTH } from '@/shared/limits';
import { vaultDatesOf, type DeducedDateFormat } from '@/vault-index/date-format';
import type { Database } from '@/vault-index/sqlite';
import {
  answerPlugin,
  INVALID_REQUEST,
  type PluginAnswer,
  type PluginAnswering,
  type PluginRequest,
  type PluginScope,
} from './plugin-answers';

const MAX_LIST_ITEMS = 500;
const MAX_CHANGED_PROPERTIES = 50;

const key = z.string().regex(/^[\p{L}_](?:[\p{L}\p{N} _.-]{0,98}[\p{L}\p{N}_.-])?$/u);
const scalar = z.union([z.string(), z.number().finite(), z.boolean()]);
const value = z.union([scalar, z.array(scalar).max(MAX_LIST_ITEMS), z.null()]);
const changes = z.record(key, value).refine((changed) => Object.keys(changed).length <= MAX_CHANGED_PROPERTIES);
/** Only compared, never written: anything a note holds. */
const expected = z
  .record(key, z.json())
  .refine((seen) => Object.keys(seen).length <= MAX_CHANGED_PROPERTIES)
  .transform((seen) => seen as PropertyChanges);
const noteText = z.string().max(MAX_NOTE_LENGTH);

const requestSchema: z.ZodType<PluginRequest> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('listNotes') }),
  z.object({ type: z.literal('readNote'), path: z.string() }),
  z.object({ type: z.literal('setProperties'), path: z.string(), set: changes, expect: expected }),
  z.object({ type: z.literal('setBody'), path: z.string(), text: noteText, version: z.string() }),
  z.object({ type: z.literal('createNote'), name: z.string().max(MAX_TITLE_LENGTH), text: noteText }),
  z.object({ type: z.literal('openWikilink'), path: z.string(), target: z.string().max(MAX_TITLE_LENGTH) }),
]);

interface Index {
  db: Database;
  settings: VaultSettings;
  dateFormat: DeducedDateFormat;
}

export async function answerPluginRequest(index: Index, plugin: PluginScope, raw: unknown): Promise<PluginAnswer> {
  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) return INVALID_REQUEST;
  try {
    return await answerPlugin(siteAnswering(index), plugin, parsed.data);
  } catch (error) {
    if (error instanceof NoteConflictError) return { status: 409, body: { error: error.message } };
    throw error;
  }
}

const siteAnswering = ({ db, settings, dateFormat }: Index): PluginAnswering => ({
  db,
  settings,
  dateFormat: vaultDatesOf(settings, dateFormat).format,
  vault: siteVault(settings.vaultDir),
  versionOf: bodyVersion,
});
