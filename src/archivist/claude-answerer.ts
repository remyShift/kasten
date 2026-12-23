import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';
import type { Answerer } from './answerer';
import { promptFor, systemPrompt } from './context';
import { linesOf } from './lines';
import { programEnvironment } from './program-environment';

export interface ClaudeProgram {
  model: string;
  command: string;
  instructions?: string;
}

/** The folder claude runs in, which must hold none of the instructions it would load, and how to leave it. */
export interface Workplace {
  folder: string;
  leave: () => Promise<void>;
}

type Child = ChildProcessByStdio<Writable, Readable, Readable>;

interface StreamLine {
  type?: string;
  subtype?: string;
  is_error?: boolean;
  result?: string;
  event?: { type?: string; delta?: { type?: string; text?: string } };
}

interface Ending {
  code: number | null;
  error?: Error;
  stderr: string;
}

const MAX_STDERR_CHARS = 8192;

/**
 * `claude -p` on the user's own subscription: the API key is removed from its environment, it gets
 * no tools and no MCP server, and runs where no project instructions are loaded.
 */
export function createClaudeAnswerer(claude: ClaudeProgram, enter: () => Promise<Workplace>): Answerer {
  return {
    async *answer(context, signal) {
      signal.throwIfAborted();
      const { folder, leave } = await enter();
      const child = start(claude, folder);
      const ended = endingOf(child);
      const kill = () => child.kill('SIGTERM');
      signal.addEventListener('abort', kill, { once: true });
      child.stdin.on('error', () => {}); // a child that failed to start closes its stdin early
      child.stdin.end(promptFor(context));
      try {
        const result = yield* textsOf(child);
        const ending = await ended;
        signal.throwIfAborted();
        refuseFailure(claude.command, result, ending);
      } finally {
        signal.removeEventListener('abort', kill);
        if (child.exitCode === null && child.signalCode === null) kill();
        await leave();
      }
    },
  };
}

function start({ model, command, instructions = '' }: ClaudeProgram, cwd: string): Child {
  const env = programEnvironment(command, process.env);
  const args = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--model', model];
  args.push('--tools', '', '--strict-mcp-config', '--append-system-prompt', systemPrompt(instructions));
  return spawn(command, args, { cwd, env: { ...env, ANTHROPIC_API_KEY: undefined }, stdio: ['pipe', 'pipe', 'pipe'] });
}

function endingOf(child: Child): Promise<Ending> {
  let stderr = '';
  // Only the end is kept: a chatty child must not fill the memory, and the error is usually last.
  child.stderr.on('data', (chunk) => (stderr = (stderr + chunk).slice(-MAX_STDERR_CHARS)));
  return new Promise((resolve) => {
    child.once('error', (error) => resolve({ code: null, error, stderr }));
    child.once('close', (code) => resolve({ code, stderr: stderr.trim() }));
  });
}

/** Gives the texts of the answer, and returns the line that says how it went. */
async function* textsOf(child: Child): AsyncGenerator<string, StreamLine | null> {
  let result: StreamLine | null = null;
  for await (const line of linesOf(child.stdout.setEncoding('utf8') as AsyncIterable<string>)) {
    const parsed = parseLine(line);
    if (parsed?.type === 'result') result = parsed;
    const text = parsed && textIn(parsed);
    if (text) yield text;
  }
  return result;
}

function textIn({ type, event }: StreamLine): string | undefined {
  const isText = type === 'stream_event' && event?.type === 'content_block_delta' && event.delta?.type === 'text_delta';
  return isText ? event.delta?.text : undefined;
}

/** Null for what is not a line of stream-json. */
function parseLine(line: string): StreamLine | null {
  try {
    return JSON.parse(line) as StreamLine;
  } catch {
    return null;
  }
}

function refuseFailure(command: string, result: StreamLine | null, { code, error, stderr }: Ending): void {
  if (error) throw new Error(`Could not start ${command}: ${error.message}`);
  if (result && (result.is_error || result.subtype !== 'success')) {
    throw new Error(`claude failed: ${result.result || stderr}`);
  }
  if (code !== 0) throw new Error(`claude exited with ${code}: ${stderr}`);
  if (!result) throw new Error(`claude ended without a result: ${stderr}`);
}
