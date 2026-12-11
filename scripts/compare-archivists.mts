/**
 * Spike: compares a local model and `claude -p` on real questions about the vault.
 * Usage: pnpm spike <questions.json>   (a JSON array of strings, kept out of the repo)
 * Writes a markdown report to compare-archivists.local.md for manual grading.
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadSettings } from '../src/settings/settings';

const LOCAL_URL = process.env.LOCAL_LLM_URL ?? 'http://127.0.0.1:8080/v1/chat/completions';
const SYSTEM =
  'You are the archivist of a personal Obsidian vault. Answer in the language of the question, using only the excerpts provided. Cite the notes you use as [[Title]]. If the excerpts are not enough, say so in one sentence.';

interface Answer {
  text: string;
  ms: number;
  detail: string;
}

async function retrieve(client: Client, tool: string, question: string): Promise<string> {
  const res = await client.callTool({ name: tool, arguments: { query: question, limit: 8 } });
  return (res.content as { type: string; text?: string }[]).map((c) => c.text ?? '').join('\n');
}

const promptFor = (question: string, excerpts: string) => `Vault excerpts:\n\n${excerpts}\n\nQuestion: ${question}`;

async function askLocal(prompt: string): Promise<Answer> {
  const t0 = performance.now();
  const res = await fetch(LOCAL_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: prompt }], temperature: 0.2 }),
  });
  const json = (await res.json()) as {
    choices: { message: { content: string } }[];
    usage?: { prompt_tokens: number; completion_tokens: number };
  };
  return {
    text: json.choices[0].message.content,
    ms: performance.now() - t0,
    detail: json.usage ? `${json.usage.prompt_tokens} in / ${json.usage.completion_tokens} out` : '',
  };
}

/** Runs `claude -p` with no tools, from an empty folder, on the subscription (the API key is removed from the env). */
function askClaude(prompt: string, model: string, cwd: string): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const t0 = performance.now();
    const env = { ...process.env };
    delete env.ANTHROPIC_API_KEY;
    const child = spawn(
      'claude',
      ['-p', '--output-format', 'json', '--model', model, '--tools', '', '--strict-mcp-config', '--append-system-prompt', SYSTEM],
      { cwd, env },
    );
    let out = '';
    let err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => {
      if (code !== 0) return reject(new Error(`claude exited with ${code}: ${err}`));
      const json = JSON.parse(out) as {
        result: string;
        usage?: { input_tokens: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number; output_tokens: number };
      };
      const u = json.usage;
      const input = u ? u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) : 0;
      resolve({ text: json.result, ms: performance.now() - t0, detail: u ? `${input} in / ${u.output_tokens} out` : '' });
    });
    child.stdin.end(prompt);
  });
}

async function main() {
  const questionsFile = process.argv[2];
  if (!questionsFile) throw new Error('Usage: pnpm spike <questions.json>');
  const questions = JSON.parse(await readFile(questionsFile, 'utf8')) as string[];
  const settings = await loadSettings();
  if (!settings.semanticSearch) throw new Error('semanticSearch is not configured');

  const client = new Client({ name: 'tiroir-spike', version: '0.0.0' });
  await client.connect(new StdioClientTransport({ command: settings.semanticSearch.command, args: settings.semanticSearch.args }));
  const emptyDir = await mkdtemp(join(tmpdir(), 'tiroir-archivist-'));

  const report = ['# Archivist comparison', '', 'Grade each answer from 0 to 3 (0 wrong, 1 vague, 2 correct, 3 useful).', ''];
  for (const question of questions) {
    const prompt = promptFor(question, await retrieve(client, settings.semanticSearch.tool, question));
    const answers: [string, Answer][] = [
      ['local', await askLocal(prompt)],
      ['haiku', await askClaude(prompt, 'haiku', emptyDir)],
      ['sonnet', await askClaude(prompt, 'sonnet', emptyDir)],
    ];
    report.push(`## ${question}`, '');
    for (const [name, a] of answers) report.push(`### ${name} · ${Math.round(a.ms)} ms · ${a.detail}`, '', a.text, '', 'Grade:', '');
    console.log(`done: ${question}`);
  }
  await client.close();
  await writeFile('compare-archivists.local.md', report.join('\n'));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
