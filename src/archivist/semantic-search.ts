import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';
import type { McpSearch } from '@/settings/user-config';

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
const holder = globalThis as typeof globalThis & { [CLIENTS_KEY]?: Map<string, Promise<Client>> };
const clients = (holder[CLIENTS_KEY] ??= new Map());

const CALL_TIMEOUT_MS = 5000; // default, overridable per search

const keyOf = (config: McpSearch) => JSON.stringify([config.command, config.args]);

function connect(config: McpSearch): Promise<Client> {
  const key = keyOf(config);
  let client = clients.get(key);
  if (!client) {
    const pending = (async () => {
      const c = new Client({ name: 'kasten', version: '0.1.0' });
      // A server that exits must not stay cached: the next search starts a new one.
      c.onclose = () => {
        if (clients.get(key) === pending) clients.delete(key);
      };
      await c.connect(new StdioClientTransport({ command: config.command, args: config.args, stderr: 'ignore' }));
      return c;
    })();
    pending.catch(() => clients.delete(key));
    clients.set(key, pending);
    client = pending;
  }
  return client;
}

/** Closes a connection that failed, and forgets it unless a newer one already replaced it. */
async function evict(config: McpSearch, client: Promise<Client>): Promise<void> {
  const key = keyOf(config);
  if (clients.get(key) === client) clients.delete(key);
  await client.then((c) => c.close()).catch(() => {});
}

const isTimeout = (error: unknown) => error instanceof McpError && error.code === ErrorCode.RequestTimeout;

export async function closeMcpClients(): Promise<void> {
  const all = [...clients.values()];
  clients.clear();
  await Promise.all(all.map(async (c) => (await c).close().catch(() => {})));
}

/** Semantic search backed by any MCP server with a search tool; argument names come from the config. */
export function createMcpSemanticSearch(
  config: McpSearch,
  notePaths: () => string[],
  { callTimeoutMs = CALL_TIMEOUT_MS }: { callTimeoutMs?: number } = {},
): SemanticSearch {
  return {
    async search(query, limit) {
      const ask = async (client: Promise<Client>) =>
        (await client).callTool(
          { name: config.tool, arguments: { [config.queryArgument]: query, [config.limitArgument]: limit } },
          undefined,
          { timeout: callTimeoutMs },
        );
      const client = connect(config);
      let result;
      try {
        result = await ask(client);
      } catch (error) {
        // A slow server is still alive: keep it and let this search fail rather than pile up servers.
        if (isTimeout(error)) throw error;
        // The server may have died between two searches: close that connection and try once more.
        await evict(config, client);
        result = await ask(connect(config));
      }
      const text = (result.content as { type: string; text?: string }[]).map((c) => c.text ?? '').join('\n');
      return notePathsInText(text, notePaths()).slice(0, limit);
    },
  };
}
