// A minimal MCP search server for tests: returns a markdown report that mentions note paths.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const server = new McpServer({ name: 'fake-search', version: '0.0.0' });
// --crash-after-call makes the server die right after answering, like a crashed search server.
const crashAfterCall = process.argv.includes('--crash-after-call');

server.registerTool('search', { description: 'Fake semantic search', inputSchema: { query: z.string(), limit: z.number() } }, async ({ query, limit }) => {
  if (crashAfterCall) setTimeout(() => process.exit(1), 50);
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
