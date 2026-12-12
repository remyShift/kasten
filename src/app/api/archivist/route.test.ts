import Database from 'better-sqlite3';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArchivistEvent } from '@/archivist/ask';
import { latestAnswers, openHistory, readAnswer } from '@/archivist/history';
import { closeMcpClients } from '@/archivist/semantic-search';
import { readEvents } from '@/features/archivist/events';
import type { VaultSettings } from '@/settings/settings';
import { rebuildIndex } from '@/vault-index/index-service';
import { testVault } from '../test-vault';

const FAKE_CLAUDE = fileURLToPath(new URL('../../../../test/fixtures/archivist/fake-claude.mjs', import.meta.url));
const FAKE_MCP = fileURLToPath(new URL('../../../../test/fixtures/mcp/fake-search-server.mjs', import.meta.url));

// The history lives in the data dir: point it at a fresh folder before the route opens it.
process.env.KASTEN_DATA_DIR = mkdtempSync(join(tmpdir(), 'kasten-archivist-data-'));

let index: { db: Database.Database; settings: VaultSettings };
vi.mock('@/vault-index/index-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/vault-index/index-service')>()),
  getIndex: () => index,
}));
const { POST } = await import('./route');

/** A stand-in for an OpenAI-compatible server: records each request and answers with `reply`. */
const requests: { model?: string; messages: { role: string; content: string }[] }[] = [];
let reply: (res: ServerResponse) => void;
const sse = (delta: object) => `data: ${JSON.stringify({ choices: [{ index: 0, delta }] })}\n\n`;
const answering =
  (...chunks: string[]) =>
  (res: ServerResponse) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end([...chunks.map((content) => sse({ content })), 'data: [DONE]\n\n'].join(''));
  };
const server = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    requests.push(JSON.parse(body));
    reply(res);
  });
});
let localUrl = '';

beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const address = server.address();
  localUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}/v1/chat/completions`;
});

afterAll(async () => {
  server.closeAllConnections();
  server.close();
  await closeMcpClients();
});

/** A vault holding `files`, indexed, with every mode configured and no semantic search. */
async function vault(files: Record<string, string>): Promise<VaultSettings> {
  const settings = testVault();
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(settings.vaultDir, path)), { recursive: true });
    writeFileSync(join(settings.vaultDir, path), content);
  }
  settings.archivist = {
    defaultMode: 'search',
    local: { url: localUrl, model: '', options: {} },
    claude: { model: 'haiku', command: FAKE_CLAUDE },
    instructions: '',
  };
  const db = new Database(':memory:');
  await rebuildIndex(db, settings);
  index = { db, settings };
  return settings;
}

/** The status of a response, its body left unread. */
const statusOf = async (response: Promise<Response>) => {
  const { status, body } = await response;
  await body?.cancel();
  return status;
};
const post = (body: unknown, signal?: AbortSignal) =>
  POST(
    new Request('http://127.0.0.1:3000/api/archivist', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
      signal,
    }),
  );

async function ask(question: string, mode: string) {
  const response = await post({ question, mode });
  const events: ArchivistEvent[] = [];
  for await (const event of readEvents(response.body!)) events.push(event);
  return { response, events };
}

type Done = Extract<ArchivistEvent, { type: 'done' }>;
const doneOf = (events: ArchivistEvent[]) => events.find((e): e is Done => e.type === 'done')!;
const newestSaved = () => latestAnswers(openHistory())[0]?.id ?? 0;
/** The excerpts the model was given, by note path, as read from the prompt it received. */
function excerptsSent(): Map<string, string> {
  const prompt = requests.at(-1)!.messages.at(-1)!.content;
  const found = prompt.matchAll(/^### \[\[.+?\]\] \((.+?)\)\n\n([\s\S]*?)(?=\n\n### \[\[|\n\nQuestion: )/gm);
  return new Map([...found].map((m) => [m[1], m[2]]));
}

const KNOWLEDGE = {
  'Knowledge/CQRS.md': '---\ntags: [ddd]\n---\nCQRS splits reads from writes.',
  'Knowledge/Architecture/Repository.md': 'A repository gives access to aggregates.',
  'Knowledge/Blind spots.md': 'Things a repository hides from aggregates.',
  'Logs/Repository.md': 'Repository log about aggregates.',
};

beforeEach(() => {
  reply = answering('An answer.');
});

describe('POST /api/archivist', () => {
  it('streams the notes consulted, then the answer as it comes, then the sources and the saved entry, as NDJSON', async () => {
    await vault(KNOWLEDGE);
    reply = answering('Reads and writes ', 'split ([[CQRS]]).');
    const { response, events } = await ask('What is CQRS?', 'local');
    expect(response.headers.get('content-type')).toBe('application/x-ndjson; charset=utf-8');
    expect(events.map((e) => e.type)).toEqual(['sources', 'text', 'text', 'done']);
    expect(events[0]).toMatchObject({ sources: [{ path: 'Knowledge/CQRS.md', cited: false }] });
    expect(events.filter((e) => e.type === 'text').map((e) => e.text)).toEqual([
      'Reads and writes ',
      'split ([[CQRS]]).',
    ]);
    const done = doneOf(events);
    expect(done.sources).toEqual([
      { path: 'Knowledge/CQRS.md', title: 'CQRS', cited: true, snippet: 'CQRS splits reads from writes.' },
    ]);
    expect(readAnswer(openHistory(), done.historyId)).toMatchObject({
      question: 'What is CQRS?',
      answer: 'Reads and writes split ([[CQRS]]).',
      mode: 'local',
      sources: done.sources,
      createdAt: expect.any(Date),
    });
  });

  it('lists the cited notes first, in order of first citation, then the other notes consulted', async () => {
    await vault(KNOWLEDGE);
    reply = answering('See [[Blind spots]], then [[cqrs]] and [[Blind spots]] again.');
    const { events } = await ask('aggregates writes', 'local');
    const sources = doneOf(events).sources.map((s) => [s.path, s.cited]);
    expect(sources.slice(0, 2)).toEqual([
      ['Knowledge/Blind spots.md', true],
      ['Knowledge/CQRS.md', true],
    ]);
    expect(sources.slice(2).sort()).toEqual([
      ['Knowledge/Architecture/Repository.md', false],
      ['Logs/Repository.md', false],
    ]);
  });

  it('resolves citations among the notes consulted the way Obsidian does: headings, aliases, partial paths', async () => {
    await vault(KNOWLEDGE);
    reply = answering('[[CQRS#Reads|reads]] and [[Logs/Repository|the log]]');
    const { events } = await ask('aggregates writes', 'local');
    expect(
      doneOf(events)
        .sources.filter((s) => s.cited)
        .map((s) => s.path),
    ).toEqual(['Knowledge/CQRS.md', 'Logs/Repository.md']);
  });

  it('opens any wikilink of the answer across the vault, but only cites the notes consulted', async () => {
    await vault({ ...KNOWLEDGE, 'Other/DTO.md': 'Data transfer object.' });
    reply = answering('It splits reads ([[CQRS]], [[DTO]], [[Nowhere]]).');
    const done = doneOf((await ask('What is CQRS?', 'local')).events);
    expect(done.links).toEqual({ cqrs: 'Knowledge/CQRS.md', dto: 'Other/DTO.md' });
    expect(done.sources.map((s) => [s.path, s.cited])).toEqual([['Knowledge/CQRS.md', true]]);
  });

  it('only lists the notes found in search mode, without asking any model', async () => {
    await vault(KNOWLEDGE);
    const asked = requests.length;
    const { events } = await ask('aggregates', 'search');
    expect(events.map((e) => e.type)).toEqual(['sources', 'done']);
    expect(requests.length).toBe(asked);
    const done = doneOf(events);
    expect(done.sources).toHaveLength(3);
    expect(readAnswer(openHistory(), done.historyId)).toMatchObject({
      answer: '',
      mode: 'search',
      sources: done.sources,
    });
  });

  it('gives each source a short snippet of its excerpt on one line', async () => {
    await vault({ 'A.md': `# A\n\nfirst line\n${'walrus '.repeat(200)}` });
    const [source] = doneOf((await ask('walrus', 'search')).events).sources;
    expect(source.snippet.startsWith('A first line walrus')).toBe(true);
    expect(source.snippet.length).toBeLessThanOrEqual(241);
    expect(source.snippet.endsWith('…')).toBe(true);
  });

  it('answers with no sources when nothing is found, telling the model there is no excerpt', async () => {
    await vault(KNOWLEDGE);
    const { events } = await ask('zzzqqq', 'local');
    expect(events.map((e) => e.type)).toEqual(['sources', 'text', 'done']);
    expect(doneOf(events).sources).toEqual([]);
    expect(requests.at(-1)!.messages.at(-1)!.content).toMatch(/^Vault excerpts:\n\n\(none\)\n/);
  });

  it('reports a failing model as an error and saves nothing', async () => {
    await vault(KNOWLEDGE);
    const before = newestSaved();
    const { events } = await ask('What is CQRS? FAKE_ERROR', 'claude');
    expect(events.map((e) => e.type)).toEqual(['sources', 'error']);
    expect(events.at(-1)).toMatchObject({ message: expect.stringMatching(/refused/) });
    expect(newestSaved()).toBe(before);
  });

  it('fails the answer when claude exits in error without a result, with the end of what it printed', async () => {
    await vault(KNOWLEDGE);
    const { events } = await ask('What is CQRS? FAKE_NOISY', 'claude');
    expect(events.at(-1)).toMatchObject({ type: 'error', message: expect.stringMatching(/the real error/) });
  });

  it('reports the status and error of a local server that refuses the question', async () => {
    await vault(KNOWLEDGE);
    reply = (res) => {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end('{"error":{"message":"model not loaded"}}');
    };
    expect((await ask('What is CQRS?', 'local')).events.at(-1)).toMatchObject({
      type: 'error',
      message: expect.stringMatching(/500.*model not loaded/),
    });
  });

  it('reports an error the local server sends in the middle of its stream, and saves nothing', async () => {
    await vault(KNOWLEDGE);
    const before = newestSaved();
    reply = (res) => {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.end(`${sse({ content: 'half' })}data: {"error":{"message":"out of memory"}}\n\n`);
    };
    const { events } = await ask('What is CQRS?', 'local');
    expect(events.map((e) => e.type)).toEqual(['sources', 'text', 'error']);
    expect(events.at(-1)).toMatchObject({ message: expect.stringMatching(/out of memory/) });
    expect(newestSaved()).toBe(before);
  });

  it('names the local model only when one is configured', async () => {
    const settings = await vault(KNOWLEDGE);
    await ask('What is CQRS?', 'local');
    expect(requests.at(-1)).not.toHaveProperty('model');
    settings.archivist.local = { url: localUrl, model: 'qwen', options: {} };
    await ask('What is CQRS?', 'local');
    expect(requests.at(-1)).toMatchObject({ model: 'qwen', stream: true });
  });

  describe('when the question is abandoned', () => {
    const alive = (pid: number) => {
      try {
        process.kill(pid, 0);
        return true;
      } catch {
        return false;
      }
    };

    it('ends quietly, saves nothing and stops claude when the request is closed', async () => {
      await vault(KNOWLEDGE);
      const before = newestSaved();
      const pidFile = join(mkdtempSync(join(tmpdir(), 'kasten-claude-')), 'pid');
      process.env.FAKE_CLAUDE_PID_FILE = pidFile;
      const controller = new AbortController();
      const events: ArchivistEvent[] = [];
      try {
        const response = await post({ question: 'What is CQRS? FAKE_SLOW', mode: 'claude' }, controller.signal);
        for await (const event of readEvents(response.body!)) {
          events.push(event);
          if (event.type === 'text') controller.abort();
        }
      } finally {
        delete process.env.FAKE_CLAUDE_PID_FILE;
      }
      expect(events.map((e) => e.type)).toEqual(['sources', 'text']);
      expect(newestSaved()).toBe(before);
      await vi.waitFor(() => expect(alive(Number(readFileSync(pidFile, 'utf8').trim()))).toBe(false), {
        timeout: 3_000,
      });
    }, 10_000);

    it('stops claude when the response stream is cancelled', async () => {
      await vault(KNOWLEDGE);
      const pidFile = join(mkdtempSync(join(tmpdir(), 'kasten-claude-')), 'pid');
      process.env.FAKE_CLAUDE_PID_FILE = pidFile;
      const before = newestSaved();
      try {
        const response = await post({ question: 'What is CQRS? FAKE_SLOW', mode: 'claude' });
        const reader = response.body!.getReader();
        const decoder = new TextDecoder();
        let read = '';
        while (!read.includes('"type":"text"')) read += decoder.decode((await reader.read()).value);
        await reader.cancel();
      } finally {
        delete process.env.FAKE_CLAUDE_PID_FILE;
      }
      await vi.waitFor(() => expect(alive(Number(readFileSync(pidFile, 'utf8').trim()))).toBe(false), {
        timeout: 3_000,
      });
      expect(newestSaved()).toBe(before);
    }, 10_000);
  });

  describe('the context the model answers from', () => {
    it('is the notes of the semantic search, in its order, labelled by file name and path rather than by what the search called them', async () => {
      const settings = await vault(KNOWLEDGE);
      settings.semanticSearch = {
        command: process.execPath,
        args: [FAKE_MCP],
        tool: 'search',
        queryArgument: 'query',
        limitArgument: 'limit',
      };
      const { events } = await ask('What hides aggregates?', 'local');
      expect(doneOf(events).sources.map((s) => s.path)).toEqual([
        'Knowledge/Architecture/Repository.md',
        'Knowledge/Blind spots.md',
      ]);
      const prompt = requests.at(-1)!.messages.at(-1)!.content;
      expect(prompt.match(/^### .*$/gm)).toEqual([
        '### [[Repository]] (Knowledge/Architecture/Repository.md)',
        '### [[Blind spots]] (Knowledge/Blind spots.md)',
      ]);
      expect(excerptsSent().get('Knowledge/Blind spots.md')).toBe('Things a repository hides from aggregates.');
    }, 20_000);

    it('falls back to full-text search when the semantic search finds nothing or fails', async () => {
      const settings = await vault({ 'Pets/Otter.md': 'An otter note.' });
      settings.semanticSearch = {
        command: process.execPath,
        args: [FAKE_MCP],
        tool: 'search',
        queryArgument: 'query',
        limitArgument: 'limit',
      };
      expect(doneOf((await ask('otter', 'search')).events).sources.map((s) => s.path)).toEqual(['Pets/Otter.md']);
      settings.semanticSearch = {
        command: '/nowhere/search-server',
        args: [],
        tool: 'search',
        queryArgument: 'query',
        limitArgument: 'limit',
      };
      expect(doneOf((await ask('otter', 'search')).events).sources.map((s) => s.path)).toEqual(['Pets/Otter.md']);
    }, 20_000);

    it('gives each note without its frontmatter, then the question followed by the language instruction', async () => {
      await vault(KNOWLEDGE);
      await ask("Qu'est-ce que CQRS ?", 'local');
      expect(excerptsSent().get('Knowledge/CQRS.md')).toBe('CQRS splits reads from writes.');
      const [system, user] = requests.at(-1)!.messages;
      expect(system.role).toBe('system');
      expect(system.content).toMatch(/\[\[Title\]\]/);
      expect(system.content).toMatch(/language of the question/);
      expect(system.content).toMatch(/only the excerpts/);
      expect(user.content).toContain('### [[CQRS]] (Knowledge/CQRS.md)');
      expect(user.content.slice(user.content.indexOf("Question: Qu'est-ce que CQRS ?"))).toMatch(
        /^Question: .*\n.*same language as the question/,
      );
    });

    it('cuts a long note, and stops adding notes once the whole context is full', async () => {
      await vault({
        'Long.md': `zebra ${'a'.repeat(8000)}`,
        ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`Yak ${i}.md`, `yak ${'b'.repeat(4000)}`])),
      });
      await ask('zebra', 'local');
      const [long] = excerptsSent().values();
      expect(long.length).toBeLessThanOrEqual(4001);
      expect(long.endsWith('…')).toBe(true);

      await ask('yak', 'local');
      const excerpts = [...excerptsSent().values()];
      expect(excerpts.length).toBeGreaterThan(1);
      expect(excerpts.length).toBeLessThan(8);
      expect(excerpts.reduce((sum, e) => sum + e.length, 0)).toBeLessThanOrEqual(16000 + excerpts.length);
    });

    it('never cuts a character in half', async () => {
      await vault({ 'Emoji.md': `owls ${'😀'.repeat(4000)}` });
      await ask('owls', 'local');
      const [excerpt] = excerptsSent().values();
      expect(excerpt).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
      expect(excerpt.endsWith('😀…')).toBe(true);
    });

    it('skips a note deleted since indexing, and one replaced by a link out of the vault', async () => {
      const settings = await vault({ 'Gone.md': 'ghost one', 'Escaped.md': 'ghost two', 'Kept.md': 'ghost three' });
      const outside = mkdtempSync(join(tmpdir(), 'kasten-outside-'));
      writeFileSync(join(outside, 'secret.md'), 'ghost secret');
      unlinkSync(join(settings.vaultDir, 'Gone.md'));
      rmSync(join(settings.vaultDir, 'Escaped.md'));
      symlinkSync(join(outside, 'secret.md'), join(settings.vaultDir, 'Escaped.md'));
      const { events } = await ask('ghost', 'search');
      expect(doneOf(events).sources.map((s) => s.path)).toEqual(['Kept.md']);
    });
  });

  describe('refuses with 400', () => {
    it('a body that is not JSON, an empty question or one over 4000 characters', async () => {
      await vault(KNOWLEDGE);
      expect(await statusOf(post('not json'))).toBe(400);
      expect(await statusOf(post({ question: '   ', mode: 'search' }))).toBe(400);
      expect(await statusOf(post({ question: 'a'.repeat(4001), mode: 'search' }))).toBe(400);
      expect(await statusOf(post({ question: 'a'.repeat(4000), mode: 'search' }))).toBe(200);
    });

    it('a mode whose model is not configured; search needs nothing', async () => {
      const settings = await vault(KNOWLEDGE);
      settings.archivist = { defaultMode: 'search', local: null, claude: null, instructions: '' };
      expect(await statusOf(post({ question: 'q', mode: 'local' }))).toBe(400);
      expect(await statusOf(post({ question: 'q', mode: 'claude' }))).toBe(400);
      expect(await statusOf(post({ question: 'q', mode: 'other' }))).toBe(400);
      expect(await statusOf(post({ question: 'q', mode: 'search' }))).toBe(200);
      settings.archivist.claude = { model: 'haiku', command: FAKE_CLAUDE };
      expect(await statusOf(post({ question: 'What is CQRS?', mode: 'claude' }))).toBe(200);
    });
  });
});
