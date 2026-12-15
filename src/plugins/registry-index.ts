import { z } from 'zod';
import { fetchBytes, isAllowedAddress } from './downloads';
import { PLUGIN_ID } from './manifest';

/**
 * The index of the registry the owner reviews (ADR 0033): what Kasten offers to install, each plugin
 * pinned to the hash of the files the owner reviewed.
 */

export const DEFAULT_REGISTRY_URL = 'https://raw.githubusercontent.com/remyShift/kasten-plugins/main/plugins.json';

const INDEX_MAX_BYTES = 1_048_576;
const INDEX_TIMEOUT_MS = 10_000;

const address = z.url().refine(isAllowedAddress);

const entrySchema = z.object({
  id: z.string().regex(PLUGIN_ID),
  name: z.string().min(1),
  author: z.string().min(1),
  description: z.string().min(1),
  repository: z.url(),
  version: z.string().min(1),
  /** The plugin API its manifest speaks, so a Kasten that does not speak it says so before any download. */
  apiVersion: z.number().int(),
  archive: address,
  hash: z.string().regex(/^[0-9a-f]{64}$/),
});

// Refused whole, as a manifest is: an index the owner merged reads entirely, or something is wrong with it.
const indexSchema = z
  .object({ plugins: z.array(entrySchema) })
  .refine(({ plugins }) => new Set(plugins.map(({ id }) => id)).size === plugins.length);

export type RegistryEntry = z.infer<typeof entrySchema>;

export type IndexRead = { ok: true; entries: RegistryEntry[] } | { ok: false; reason: 'unreachable' | 'unreadable' };

export async function fetchRegistryIndex(url: string): Promise<IndexRead> {
  const bytes = await fetchBytes(url, INDEX_MAX_BYTES, INDEX_TIMEOUT_MS);
  if (!bytes) return { ok: false, reason: 'unreachable' };
  const parsed = indexSchema.safeParse(parseJson(new TextDecoder().decode(bytes)));
  return parsed.success ? { ok: true, entries: parsed.data.plugins } : { ok: false, reason: 'unreadable' };
}

/** Read from the config as written: the Marketplace works even when the rest of the config would not load. */
export function registryUrlOf(config: Record<string, unknown>): string {
  return typeof config.pluginRegistry === 'string' ? config.pluginRegistry : DEFAULT_REGISTRY_URL;
}

export const readRegistryEntry = (value: unknown): RegistryEntry | null => entrySchema.safeParse(value).data ?? null;

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
