import { z } from 'zod';
import { vaultSegments } from '@/shared/vault-path';

/** From this version on, a plugin may write the text of its folder's notes and create new ones (ADR 0035). */
export const NOTE_WRITING_API_VERSION = 2;

/** The plugin API versions this Kasten speaks (ADR 0031); dropping one is a breaking change of Kasten. */
export const KNOWN_API_VERSIONS: readonly number[] = [1, NOTE_WRITING_API_VERSION];

export const PLUGIN_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const SETTING_KEY = /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/;

/** Text the plugin writes itself, by locale: a plugin's strings are its own, not Kasten's dictionaries. */
const localized = z.union([
  z
    .string()
    .min(1)
    .transform((text): Record<string, string> => ({ en: text })),
  z.record(z.string(), z.string()),
]);

/** `init` gives the tab's own label and folder among the settings, under these names. */
const TAB_KEYS = new Set(['tabLabel', 'folder']);

const settingSchema = z
  .object({
    key: z
      .string()
      .regex(SETTING_KEY)
      .refine((key) => !TAB_KEYS.has(key)),
    label: localized.optional(),
  })
  .transform(({ key, label }) => ({ key, label: label ?? { en: key } }));

const tabSchema = z.object({
  type: z.literal('tab'),
  /** The page the frame opens, inside the plugin folder. */
  entry: z.string().refine((entry) => vaultSegments(entry) !== null),
});

const manifestSchema = z.object({
  id: z.string().regex(PLUGIN_ID),
  name: z.string().min(1),
  version: z.string().min(1),
  apiVersion: z.number().int(),
  settings: z.array(settingSchema).default([]),
  contributions: z.array(tabSchema).length(1),
});

export type PluginManifest = z.infer<typeof manifestSchema>;
export type PluginSetting = PluginManifest['settings'][number];
export type ManifestRefusal = 'invalid-manifest' | 'id-mismatch' | 'unknown-api-version';

export type ManifestRead = { ok: true; manifest: PluginManifest } | { ok: false; reason: ManifestRefusal };

/** A manifest is refused as a whole: a plugin either reads as its author meant it or does not run. */
export function readManifest(text: string, folderName: string): ManifestRead {
  const parsed = manifestSchema.safeParse(parseJson(text));
  if (!parsed.success) return { ok: false, reason: 'invalid-manifest' };
  const manifest = parsed.data;
  if (manifest.id !== folderName) return { ok: false, reason: 'id-mismatch' };
  if (!KNOWN_API_VERSIONS.includes(manifest.apiVersion)) return { ok: false, reason: 'unknown-api-version' };
  return { ok: true, manifest };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
