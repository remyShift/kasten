import { existsSync, realpathSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createClaudeAnswerer, type ClaudeProgram } from './claude-answerer';
import { SYSTEM_PROMPT, systemPrompt, type ArchivistContext } from './context';
import { enterEmptyFolder } from './empty-folder';
import { createLocalAnswerer } from './local-answerer';

const FAKE_CLAUDE = fileURLToPath(new URL('../../test/fixtures/archivist/fake-claude.mjs', import.meta.url));
const context = (question: string): ArchivistContext => ({
  question,
  notes: [{ path: 'Knowledge/CQRS.md', title: 'CQRS', excerpt: 'Split reads from writes.' }],
});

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

const claudeWith = (program: ClaudeProgram) => createClaudeAnswerer(program, enterEmptyFolder);

describe('createClaudeAnswerer', () => {
  const claude = claudeWith({ model: 'haiku', command: FAKE_CLAUDE });

  it('streams the text deltas only', async () => {
    const chunks = await collect(claude.answer(context('What is CQRS?'), new AbortController().signal));
    expect(chunks).toEqual([
      'CQRS splits reads ',
      'from writes ([[CQRS]]). ',
      'See also [[Repository|the repository]].',
    ]);
  });

  it('runs without tools from an empty folder, off the API key, with the prompt on stdin', async () => {
    const record = join(await mkdtemp(join(tmpdir(), 'kasten-claude-')), 'record.json');
    process.env.FAKE_CLAUDE_RECORD = record;
    process.env.ANTHROPIC_API_KEY = 'sk-test';
    try {
      await collect(claude.answer(context('What is CQRS?'), new AbortController().signal));
    } finally {
      delete process.env.FAKE_CLAUDE_RECORD;
      delete process.env.ANTHROPIC_API_KEY;
    }
    const seen = JSON.parse(await readFile(record, 'utf8')) as {
      args: string[];
      cwd: string;
      hasApiKey: boolean;
      prompt: string;
    };
    const valueOf = (flag: string) => seen.args[seen.args.indexOf(flag) + 1];
    expect(seen.args).toContain('-p');
    expect(seen.args).toContain('--tools');
    expect(valueOf('--tools')).toBe('');
    expect(seen.args).toContain('--strict-mcp-config');
    // What the real CLI needs to stream an answer that cites notes: stream-json only works with
    // --verbose, partial messages make it stream, and the system prompt asks for [[Title]] citations.
    expect(valueOf('--output-format')).toBe('stream-json');
    expect(seen.args).toContain('--verbose');
    expect(seen.args).toContain('--include-partial-messages');
    expect(valueOf('--append-system-prompt')).toBe(SYSTEM_PROMPT);
    expect(valueOf('--model')).toBe('haiku');
    expect(seen.hasApiKey).toBe(false);
    expect(seen.cwd.startsWith(realpathSync(tmpdir()))).toBe(true);
    expect(seen.cwd).not.toBe(realpathSync(process.cwd()));
    expect(existsSync(seen.cwd)).toBe(false); // a fresh folder, removed once answered
    expect(seen.prompt).toContain('What is CQRS?');
    expect(seen.prompt).toContain('Split reads from writes.');
  });

  it('adds the instructions of the config to the system prompt it hands claude', async () => {
    const record = join(await mkdtemp(join(tmpdir(), 'kasten-claude-')), 'record.json');
    process.env.FAKE_CLAUDE_RECORD = record;
    try {
      const withInstructions = claudeWith({
        model: 'haiku',
        command: FAKE_CLAUDE,
        instructions: 'Tutoie-moi.',
      });
      await collect(withInstructions.answer(context('What is CQRS?'), new AbortController().signal));
    } finally {
      delete process.env.FAKE_CLAUDE_RECORD;
    }
    const seen = JSON.parse(await readFile(record, 'utf8')) as { args: string[] };
    expect(seen.args[seen.args.indexOf('--append-system-prompt') + 1]).toBe(systemPrompt('Tutoie-moi.'));
  });

  it('fails with the error claude reports', async () => {
    await expect(collect(claude.answer(context('FAKE_ERROR'), new AbortController().signal))).rejects.toThrow(
      /refused/,
    );
  });

  it('keeps only the end of a flood of errors', async () => {
    const failure = await collect(claude.answer(context('FAKE_NOISY'), new AbortController().signal)).catch(
      (e: Error) => e,
    );
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toMatch(/the real error/);
    expect((failure as Error).message.length).toBeLessThan(9000);
  });

  it('fails when the command cannot be started', async () => {
    const missing = claudeWith({ model: 'haiku', command: '/nowhere/claude' });
    await expect(collect(missing.answer(context('q'), new AbortController().signal))).rejects.toThrow();
  });

  it('kills claude when the question is abandoned', async () => {
    const pidFile = join(await mkdtemp(join(tmpdir(), 'kasten-claude-')), 'pid');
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
    await vi.waitFor(() => expect(alive(pid)).toBe(false), { timeout: 3_000 });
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
          res.end('{"error":{"message":"model not loaded"}}');
          return;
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
    expect(requests.at(-1)).toMatchObject({
      model: 'qwen',
      stream: true,
      messages: [{ role: 'system' }, { role: 'user' }],
    });
  });

  it('never takes the model from the extra fields, even when the config names none', async () => {
    const local = createLocalAnswerer({ url, model: '', options: { model: 'from-options' } });
    await collect(local.answer(context('What is CQRS?'), new AbortController().signal));
    expect(requests.at(-1)).not.toHaveProperty('model');
  });

  it('adds the instructions of the config to the system prompt', async () => {
    const local = createLocalAnswerer({ url, model: 'qwen', instructions: 'Tutoie-moi.' });
    await collect(local.answer(context('Qu’est-ce que CQRS ?'), new AbortController().signal));
    const system = (requests.at(-1) as { messages: { content: string }[] }).messages[0]!.content;
    expect(system).toBe(systemPrompt('Tutoie-moi.'));
    expect(system.startsWith(SYSTEM_PROMPT)).toBe(true);
    expect(system.endsWith('Tutoie-moi.')).toBe(true);
  });

  it('sends the extra request fields of the config, defaults included, never overriding model, stream or messages', async () => {
    const local = createLocalAnswerer({
      url,
      model: 'qwen',
      options: { reasoning_effort: 'none', temperature: 0.7, model: 'other', stream: false, messages: [] },
    });
    await collect(local.answer(context('What is CQRS?'), new AbortController().signal));
    expect(requests.at(-1)).toMatchObject({
      reasoning_effort: 'none',
      temperature: 0.7,
      model: 'qwen',
      stream: true,
      messages: [{ role: 'system' }, { role: 'user' }],
    });
  });

  it('fails with the error the endpoint reports', async () => {
    const local = createLocalAnswerer({ url, model: '' });
    await expect(collect(local.answer(context('FAKE_ERROR'), new AbortController().signal))).rejects.toThrow(
      /500.*model not loaded/,
    );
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
