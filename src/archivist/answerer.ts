import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import type { ArchivistSettings } from '@/settings/settings';
import { promptFor, systemPrompt, type ArchivistContext } from './context';

/** Writes the answer to a question from its context, chunk by chunk. Aborting the signal stops the model and throws. */
export interface Answerer {
  answer(context: ArchivistContext, signal: AbortSignal): AsyncIterable<string>;
}

/** Splits a byte stream into lines, whatever the chunk boundaries. */
async function* lines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let pending = '';
  const reader = body.getReader();
  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    pending += decoder.decode(read.value, { stream: true });
    const parts = pending.split('\n');
    pending = parts.pop() ?? '';
    yield* parts;
  }
  pending += decoder.decode();
  if (pending) yield pending;
}

/** Any OpenAI-compatible chat completions endpoint, streamed as server-sent events. */
export function createLocalAnswerer({
  url,
  model,
  options = {},
  instructions = '',
}: {
  url: string;
  model: string;
  options?: Record<string, unknown>;
  instructions?: string;
}): Answerer {
  return {
    async *answer(context, signal) {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          temperature: 0.2,
          // The config's extra fields may change the defaults above, never the model, the streaming or the messages.
          ...options,
          // Only the config's `model` names the model: an empty one leaves the endpoint's default.
          model: model || undefined,
          stream: true,
          messages: [
            { role: 'system', content: systemPrompt(instructions) },
            { role: 'user', content: promptFor(context) },
          ],
        }),
        signal,
      });
      if (!response.ok || !response.body) {
        throw new Error(`The local model answered ${response.status}: ${(await response.text()).slice(0, 500)}`);
      }
      for await (const line of lines(response.body)) {
        if (!line.startsWith('data:')) continue; // comments, event names, blank separators
        const data = line.slice(5).trim();
        if (data === '[DONE]') return;
        const event = JSON.parse(data) as {
          error?: { message?: string };
          choices?: { delta?: { content?: string | null } }[];
        };
        if (event.error) throw new Error(`The local model failed: ${event.error.message ?? data}`);
        // Reasoning models also stream `reasoning_content`: only the answer is kept.
        const text = event.choices?.[0]?.delta?.content;
        if (text) yield text;
      }
      signal.throwIfAborted();
    },
  };
}

const MAX_STDERR = 8 * 1024;

interface StreamLine {
  type?: string;
  subtype?: string;
  is_error?: boolean;
  result?: string;
  event?: { type?: string; delta?: { type?: string; text?: string } };
}

/**
 * `claude -p` on the user's own subscription: the API key is removed from its environment, it gets
 * no tools and no MCP server, and runs from an empty folder so no project instructions are loaded.
 */
export function createClaudeAnswerer({
  model,
  command,
  instructions = '',
}: {
  model: string;
  command: string;
  instructions?: string;
}): Answerer {
  return {
    async *answer(context, signal) {
      signal.throwIfAborted();
      const cwd = await mkdtemp(join(tmpdir(), 'kasten-archivist-'));
      const env = { ...process.env };
      delete env.ANTHROPIC_API_KEY;
      const args = [
        '-p',
        '--output-format',
        'stream-json',
        '--verbose',
        '--include-partial-messages',
        '--model',
        model,
      ];
      args.push('--tools', '', '--strict-mcp-config', '--append-system-prompt', systemPrompt(instructions));
      const child = spawn(command, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
      const exited = new Promise<{ code: number | null; error?: Error }>((resolve) => {
        child.once('error', (error) => resolve({ code: null, error }));
        child.once('close', (code) => resolve({ code }));
      });
      const kill = () => child.kill('SIGTERM');
      signal.addEventListener('abort', kill, { once: true });
      let stderr = '';
      // Only the end is kept: a chatty child must not fill the memory, and the error is usually last.
      child.stderr.on('data', (d) => (stderr = (stderr + d).slice(-MAX_STDERR)));
      child.stdin.on('error', () => {}); // a child that failed to start closes its stdin early
      child.stdin.end(promptFor(context));

      try {
        let result: StreamLine | null = null;
        for await (const line of createInterface({ input: child.stdout })) {
          if (!line.trim()) continue;
          let parsed: StreamLine;
          try {
            parsed = JSON.parse(line) as StreamLine;
          } catch {
            continue; // not a stream-json line
          }
          if (
            parsed.type === 'stream_event' &&
            parsed.event?.type === 'content_block_delta' &&
            parsed.event.delta?.type === 'text_delta'
          ) {
            if (parsed.event.delta.text) yield parsed.event.delta.text;
          } else if (parsed.type === 'result') {
            result = parsed;
          }
        }
        const { code, error } = await exited;
        signal.throwIfAborted();
        if (error) throw new Error(`Could not start ${command}: ${error.message}`);
        if (result?.is_error || (result && result.subtype !== 'success'))
          throw new Error(`claude failed: ${result.result || stderr.trim()}`);
        if (code !== 0) throw new Error(`claude exited with ${code}: ${stderr.trim()}`);
        if (!result) throw new Error(`claude ended without a result: ${stderr.trim()}`);
      } finally {
        signal.removeEventListener('abort', kill);
        if (child.exitCode === null && child.signalCode === null) kill();
        await rm(cwd, { recursive: true, force: true });
      }
    },
  };
}

/** The answerer of a mode, or null for `search` (no model) and for a mode that is not configured. */
export function answererFor(mode: string, settings: ArchivistSettings): Answerer | null {
  if (mode === 'local' && settings.local)
    return createLocalAnswerer({ ...settings.local, instructions: settings.instructions });
  if (mode === 'claude' && settings.claude)
    return createClaudeAnswerer({ ...settings.claude, instructions: settings.instructions });
  return null;
}
