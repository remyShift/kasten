// A minimal MCP search server for tests: returns a markdown report that mentions note paths.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { appendFileSync } from 'node:fs';
import { z } from 'zod';

const server = new McpServer({ name: 'fake-search', version: '0.0.0' });
// --crash-after-call makes the server die right after answering, like a crashed search server.
const crashAfterCall = process.argv.includes('--crash-after-call');
// --slow makes the server never answer in time, like an overloaded search server.
const slow = process.argv.includes('--slow');
// --pid-file <path> records each started server, so tests can count them.
const pidFile = process.argv[process.argv.indexOf('--pid-file') + 1];
if (process.argv.includes('--pid-file')) appendFileSync(pidFile, `${process.pid}\n`);

server.registerTool('search', { description: 'Fake semantic search', inputSchema: { query: z.string(), limit: z.number() } }, async ({ query, limit }) => {
  if (crashAfterCall) setTimeout(() => process.exit(1), 50);
  if (slow) await new Promise((r) => setTimeout(r, 60_000));
  return {
  content: [
    {
      type: 'text',
      text: [
        `Results for ${query} (limit ${limit})`,
        '### 1. Repository',
        '**Path:** `vault/Knowledge/Architecture/Repository.md` | **Score:** 0.81',
        '### 2. Blind spots',
        '**Path:** `vault/Knowledge/Blind spots.md` | **Score:** 0.64',
        '### 3. Repository again',
        '**Path:** `vault/Knowledge/Architecture/Repository.md` | **Score:** 0.60',
      ].join('\n'),
      },
    ],
  };
});
await server.connect(new StdioServerTransport());
