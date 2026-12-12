/**
 * The config as the settings page edits it: the JSON as written in the file (ADR 0018), each field
 * reached by its dotted key. Pure, so the form and its tests share it.
 */

export type RawConfig = Record<string, unknown>;

export interface ConfigIssue {
  path: (string | number)[];
  message: string;
}

const isObject = (value: unknown): value is RawConfig =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The value at a dotted key, or undefined when a step is missing or not an object. */
export function valueAt(config: RawConfig, key: string): unknown {
  return key.split('.').reduce<unknown>((node, segment) => (isObject(node) ? node[segment] : undefined), config);
}

/**
 * A copy of the config with the value at a dotted key replaced, the key keeping its place; missing
 * objects on the way are created. `undefined` removes the key, so the default applies again.
 */
export function withValueAt(config: RawConfig, key: string, value: unknown): RawConfig {
  const [head, ...rest] = key.split('.');
  if (rest.length > 0) {
    const inner = isObject(config[head]) ? config[head] : {};
    return { ...config, [head]: withValueAt(inner, rest.join('.'), value) };
  }
  if (value !== undefined) return { ...config, [head]: value };
  return Object.fromEntries(Object.entries(config).filter(([name]) => name !== head));
}

/** The messages of the issues at a dotted key or under it. */
export function issuesAt(issues: ConfigIssue[], key: string): string[] {
  const segments = key.split('.');
  return issues
    .filter((issue) => segments.every((segment, at) => String(issue.path[at]) === segment))
    .map((issue) => issue.message);
}

/** The lines of a text that hold something, trimmed; undefined when none does. */
export function linesOf(text: string): string[] | undefined {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.length > 0 ? lines : undefined;
}

/** A JSON object typed in a field; empty text means none. */
export function parseJsonObject(text: string): { ok: true; value: RawConfig | undefined } | { ok: false } {
  if (!text.trim()) return { ok: true, value: undefined };
  try {
    const value: unknown = JSON.parse(text);
    return isObject(value) ? { ok: true, value } : { ok: false };
  } catch {
    return { ok: false };
  }
}
