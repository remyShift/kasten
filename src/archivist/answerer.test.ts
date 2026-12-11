import { createServer, type Server } from 'node:http';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { answererFor, createClaudeAnswerer, createLocalAnswerer } from './answerer';
import type { ArchivistContext } from './context';

const FAKE_CLAUDE = fileURLToPath(new URL('../../test/fixtures/archivist/fake-claude.mjs', import.meta.url));
const context = (question: string): ArchivistContext => ({ question, notes: [{ path: 'Knowledge/CQRS.md', title: 'CQRS', excerpt: 'Split reads from writes.' }] });

async function collect(chunks: AsyncIterable<string>): Promise<string[]> {
  const all: string[] = [];
  for await (const chunk of chunks) all.push(chunk);
  return all;
}

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

describe('createClaudeAnswerer', () => {
  const claude = createClaudeAnswerer({ model: 'haiku', command: FAKE_CLAUDE });

  it('streams the text deltas only', async () => {
    const chunks = await collect(claude.answer(context('What is CQRS?'), new AbortController().signal));
    expect(chunks).toEqual(['CQRS splits reads ', 'from writes ([[CQRS]]). ', 'See also [[Repository|the repository]].']);
  });

  it('runs without tools from an empty folder, off the API key, with the prompt on stdin', async () => {
    const record = join(await mkdtemp(join(tmpdir(), 'tiroir-claude-')), 'record.json');
    process.env.FAKE_CLAUDE_RECORD = record;
    process.env.ANTHROPIC_API_KEY = 'sk-test';
    try {
      await collect(claude.answer(context('What is CQRS?'), new AbortController().signal));
    } finally {
      delete process.env.FAKE_CLAUDE_RECORD;
      delete process.env.ANTHROPIC_API_KEY;
    }
    const seen = JSON.parse(await readFile(record, 'utf8'));
    expect(seen.args.slice(0, 11)).toEqual([
      '-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--model', 'haiku', '--tools', '', '--strict-mcp-config', '--append-system-prompt',
    ]);
    expect(seen.args[11]).toMatch(/archivist/);
    expect(seen.cwd).toContain('tiroir-archivist-');
    expect(seen.hasApiKey).toBe(false);
    expect(seen.prompt).toContain('Question: What is CQRS?');
  });

  it('fails with the error claude reports', async () => {
    await expect(collect(claude.answer(context('FAKE_ERROR'), new AbortController().signal))).rejects.toThrow(/refused/);
  });

  it('keeps only the end of a flood of errors', async () => {
    const failure = await collect(claude.answer(context('FAKE_NOISY'), new AbortController().signal)).catch((e: Error) => e);
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toMatch(/the real error/);
    expect((failure as Error).message.length).toBeLessThan(9000);
  });

  it('fails when the command cannot be started', async () => {
    const missing = createClaudeAnswerer({ model: 'haiku', command: '/nowhere/claude' });
    await expect(collect(missing.answer(context('q'), new AbortController().signal))).rejects.toThrow();
  });

  it('kills claude when the question is abandoned', async () => {
    const pidFile = join(await mkdtemp(join(tmpdir(), 'tiroir-claude-')), 'pid');
    process.env.FAKE_CLAUDE_PID_FILE = pidFile;
    const controller = new AbortController();
    const chunks: string[] = [];
    try {
      await expect(
        (async () => {
          for await (const chunk of claude.answer(context('FAKE_SLOW'), controller.signal)) {
            chunks.push(chunk);
            controller.abort();
          }
        })(),
      ).rejects.toThrow();
    } finally {
      delete process.env.FAKE_CLAUDE_PID_FILE;
    }
    expect(chunks).toEqual(['CQRS splits reads ']);
    const pid = Number((await readFile(pidFile, 'utf8')).trim());
    await new Promise((r) => setTimeout(r, 200));
    expect(alive(pid)).toBe(false);
  }, 10_000);
});

describe('createLocalAnswerer', () => {
  let server: Server;
  let url = '';
  const requests: unknown[] = [];

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = '';
      req.on('data', (d) => (body += d));
      req.on('end', async () => {
        const json = JSON.parse(body);
        requests.push(json);
        const question: string = json.messages.at(-1).content;
        if (question.includes('FAKE_ERROR')) {
          res.writeHead(500, { 'content-type': 'application/json' });
          return res.end('{"error":{"message":"model not loaded"}}');
        }
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        const event = (delta: object) => `data: ${JSON.stringify({ choices: [{ index: 0, delta }] })}\n\n`;
        const stream = [
          event({ role: 'assistant', content: null }),
          event({ reasoning_content: 'thinking...' }),
          event({ content: 'CQRS splits ' }),
          ': keep-alive comment\n\n',
          event({ content: 'reads [[CQRS]].' }),
          'data: [DONE]\n\n',
          event({ content: 'after done' }),
        ].join('');
        if (question.includes('FAKE_SLOW')) {
          res.write(event({ content: 'first' }));
          return; // never ends
        }
        // Cut the stream in the middle of lines, as TCP may.
        for (let i = 0; i < stream.length; i += 7) {
          res.write(stream.slice(i, i + 7));
          await new Promise((r) => setImmediate(r));
        }
        res.end();
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const address = server.address();
    url = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}/v1/chat/completions`;
  });

  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  it('streams the content deltas until [DONE], without the reasoning', async () => {
    const local = createLocalAnswerer({ url, model: 'qwen' });
    const chunks = await collect(local.answer(context('What is CQRS?'), new AbortController().signal));
    expect(chunks.join('')).toBe('CQRS splits reads [[CQRS]].');
    expect(requests.at(-1)).toMatchObject({ model: 'qwen', stream: true, messages: [{ role: 'system' }, { role: 'user' }] });
  });

  it('fails with the error the endpoint reports', async () => {
    const local = createLocalAnswerer({ url, model: '' });
    await expect(collect(local.answer(context('FAKE_ERROR'), new AbortController().signal))).rejects.toThrow(/500.*model not loaded/);
  });

  it('stops reading when the question is abandoned', async () => {
    const local = createLocalAnswerer({ url, model: '' });
    const controller = new AbortController();
    await expect(
      (async () => {
        for await (const chunk of local.answer(context('FAKE_SLOW'), controller.signal)) {
          expect(chunk).toBe('first');
          controller.abort();
        }
      })(),
    ).rejects.toThrow();
  });
});

describe('answererFor', () => {
  it('has no model for search, nor for a mode that is not configured', () => {
    const settings = { defaultMode: 'search' as const, local: null, claude: { model: 'sonnet', command: 'claude' } };
    expect(answererFor('search', settings)).toBeNull();
    expect(answererFor('local', settings)).toBeNull();
    expect(answererFor('claude', settings)).not.toBeNull();
  });
});
