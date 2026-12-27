export type RawConfig = Record<string, unknown>;

export interface ConfigIssue {
  path: (string | number)[];
  message: string;
}

export function valueAt(config: RawConfig, key: string): unknown {
  return key.split('.').reduce<unknown>((node, segment) => (isObject(node) ? node[segment] : undefined), config);
}

export function withValueAt(config: RawConfig, key: string, value: unknown): RawConfig {
  const [head = '', ...rest] = key.split('.');
  if (rest.length > 0) {
    const inner = isObject(config[head]) ? config[head] : {};
    return { ...config, [head]: withValueAt(inner, rest.join('.'), value) };
  }
  if (value !== undefined) return { ...config, [head]: value };
  return Object.fromEntries(Object.entries(config).filter(([name]) => name !== head));
}

export function withoutNewEmptyObjects(config: RawConfig, file: unknown, kept: string[]): RawConfig {
  const entries = Object.entries(config).flatMap(([name, value]) => {
    if (!isObject(value)) return [[name, value]];
    const inFile = isObject(file) ? file[name] : undefined;
    const keptInside = kept.filter((key) => key.startsWith(`${name}.`)).map((key) => key.slice(name.length + 1));
    const inner = withoutNewEmptyObjects(value, inFile, keptInside);
    const dropped = Object.keys(inner).length === 0 && !isObject(inFile) && !kept.includes(name);
    return dropped ? [] : [[name, inner]];
  });
  return Object.fromEntries(entries);
}

export function issuesAt(issues: ConfigIssue[], key: string): string[] {
  const segments = key.split('.');
  return issues
    .filter((issue) => segments.every((segment, at) => String(issue.path[at]) === segment))
    .map((issue) => issue.message);
}

export function issuesExactlyAt(issues: ConfigIssue[], key: string): string[] {
  return issues.filter((issue) => issue.path.join('.') === key).map((issue) => issue.message);
}

export function linesOf(text: string): string[] | undefined {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.length > 0 ? lines : undefined;
}

export function parseJsonObject(text: string): { ok: true; value: RawConfig | undefined } | { ok: false } {
  if (!text.trim()) return { ok: true, value: undefined };
  try {
    const value: unknown = JSON.parse(text);
    return isObject(value) ? { ok: true, value } : { ok: false };
  } catch {
    return { ok: false };
  }
}

const isObject = (value: unknown): value is RawConfig =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
