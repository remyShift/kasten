import type { McpSearch } from '@/settings/user-config';
import { connectMcp, McpTimeout, type McpClient } from './mcp-client';

/** Finds notes close in meaning to a query. Returns vault-relative note paths, best first. */
export interface SemanticSearch {
  search(query: string, limit: number): Promise<string[]>;
}

export const noSemanticSearch: SemanticSearch = { search: async () => [] };

const BOUNDARY = /[\s`'"(\[/|*>]/;

/**
 * Note paths mentioned in a free-form text, in order of first appearance. Any search server
 * that prints the paths of the notes it found works, whatever the rest of its output looks like
 * (a prefix such as `vault/` included). A path that only appears as the tail of a longer
 * mentioned path does not count.
 */
export function notePathsInText(text: string, notePaths: string[]): string[] {
  const haystack = text.normalize('NFC');
  const hits: { path: string; start: number; end: number }[] = [];
  for (const path of notePaths) {
    const needle = path.normalize('NFC');
    for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, at + 1)) {
      if (at === 0 || BOUNDARY.test(haystack.charAt(at - 1))) hits.push({ path, start: at, end: at + needle.length });
    }
  }
  const inside = (h: { start: number; end: number }) =>
    hits.some((o) => o.end - o.start > h.end - h.start && o.start <= h.start && o.end >= h.end);
  const first = new Map<string, number>();
  for (const hit of hits) {
    if (inside(hit)) continue;
    if (!first.has(hit.path) || hit.start < (first.get(hit.path) ?? Infinity)) first.set(hit.path, hit.start);
  }
  return [...first].sort((a, b) => a[1] - b[1]).map(([path]) => path);
}

// One connection per configured server for the whole process (Next bundles routes separately, hence globalThis).
const CLIENTS_KEY = Symbol.for('kasten.mcp-clients');
const holder = globalThis as typeof globalThis & { [CLIENTS_KEY]?: Map<string, Promise<McpClient>> };
const clients = (holder[CLIENTS_KEY] ??= new Map());

const CALL_TIMEOUT_MS = 5000; // default, overridable per search

const keyOf = (config: McpSearch) => JSON.stringify([config.command, config.args]);

function connect(config: McpSearch): Promise<McpClient> {
  const key = keyOf(config);
  const connected = clients.get(key);
  if (connected) return connected;
  // A server that stops must not stay cached: the next search starts a new one.
  const client: Promise<McpClient> = connectMcp(config, () => forget(key, client));
  client.catch(() => forget(key, client));
  clients.set(key, client);
  return client;
}

/** Leaves a newer connection to the same server where it is. */
function forget(key: string, client: Promise<McpClient>): void {
  if (clients.get(key) === client) clients.delete(key);
}

async function closeQuietly(client: Promise<McpClient>): Promise<void> {
  await client.then((connected) => connected.close()).catch(() => {});
}

export async function closeMcpClients(): Promise<void> {
  const all = [...clients.values()];
  clients.clear();
  await Promise.all(all.map(closeQuietly));
}

/** Semantic search backed by any MCP server with a search tool; argument names come from the config. */
export function createMcpSemanticSearch(
  config: McpSearch,
  notePaths: () => string[],
  { callTimeoutMs = CALL_TIMEOUT_MS }: { callTimeoutMs?: number } = {},
): SemanticSearch {
  const ask = async (query: string, limit: number) => {
    const client = await connect(config);
    return client.callTool(
      config.tool,
      { [config.queryArgument]: query, [config.limitArgument]: limit },
      callTimeoutMs,
    );
  };
  return {
    async search(query, limit) {
      const client = connect(config);
      const text = await ask(query, limit).catch(async (error: unknown) => {
        // A slow server is still alive: keep it and let this search fail rather than pile up servers.
        if (error instanceof McpTimeout) throw error;
        // The server may have died between two searches: close that connection and try once more.
        forget(keyOf(config), client);
        await closeQuietly(client);
        return ask(query, limit);
      });
      return notePathsInText(text, notePaths()).slice(0, limit);
    },
  };
}
