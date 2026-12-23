import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';
import { programEnvironment } from './program-environment';

/** The program of an MCP server, which talks through its input and output. */
export interface McpServer {
  command: string;
  args: string[];
}

/** The part of MCP a search needs: a connection, and the calls to a server's tools (ADR 0046). */
export interface McpClient {
  /** The texts of what the tool answered, one under the other. */
  callTool(name: string, args: Record<string, unknown>, timeoutMs: number): Promise<string>;
  close(): Promise<void>;
  readonly pid: number;
}

/** The server is slow, not dead: it keeps its connection. */
export class McpTimeout extends Error {}

const PROTOCOL_VERSION = '2025-11-25';
/** Nothing used here differs from one to the other. */
const KNOWN_VERSIONS = [PROTOCOL_VERSION, '2025-06-18', '2025-03-26', '2024-11-05', '2024-10-07'];
/** A search server may load its model before it answers. */
const START_TIMEOUT_MS = 60_000;
const GRACE_MS = 2000;
const MAX_MESSAGE_CHARS = 10_000_000;
const METHOD_NOT_FOUND = -32_601;
/** What a server gets of the environment: the rest can hold secrets that are none of its business. */
const SHARED_ENVIRONMENT = ['HOME', 'LOGNAME', 'PATH', 'SHELL', 'TERM', 'USER'];

interface Message {
  id?: number | string;
  method?: string;
  result?: unknown;
  error?: { message?: string };
}

interface ToolResult {
  content?: { type: string; text?: string }[];
}

interface Waiting {
  resolve: (result: unknown) => void;
  reject: (error: Error) => void;
}

/** Starts a server and agrees with it on a version. `onStop` is told once the server is gone, whatever the reason. */
export async function connectMcp(server: McpServer, onStop: () => void = () => {}): Promise<McpClient> {
  const connection = new Connection(server, onStop);
  try {
    await initialize(connection);
  } catch (error) {
    void connection.close();
    throw error;
  }
  return {
    pid: connection.pid,
    close: () => connection.close(),
    callTool: async (name, args, timeoutMs) => {
      const result = await connection.request('tools/call', { name, arguments: args }, timeoutMs);
      return ((result as ToolResult).content ?? []).map(({ text }) => text ?? '').join('\n');
    },
  };
}

async function initialize(connection: Connection): Promise<void> {
  const asked = {
    protocolVersion: PROTOCOL_VERSION,
    capabilities: {},
    clientInfo: { name: 'kasten', version: '0.1.0' },
  };
  const { protocolVersion } = (await connection.request('initialize', asked, START_TIMEOUT_MS)) as {
    protocolVersion: string;
  };
  if (!KNOWN_VERSIONS.includes(protocolVersion)) {
    throw new Error(`The search server speaks an unknown version of MCP: ${protocolVersion}`);
  }
  connection.send({ method: 'notifications/initialized' });
}

/** One JSON-RPC message per line, both ways. */
class Connection {
  readonly #child: ChildProcessByStdio<Writable, Readable, null>;
  readonly #waiting = new Map<number, Waiting>();
  readonly #exited: Promise<void>;
  #failure: Error | null = null;
  #unread = '';
  #lastId = 0;

  constructor({ command, args }: McpServer, onStop: () => void) {
    this.#child = spawn(command, args, {
      env: programEnvironment(command, sharedEnvironment()),
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    this.#child.on('error', (error) => this.#fail(error));
    // A server that stopped closes its input: the call under way is told by `close`.
    this.#child.stdin.on('error', () => {});
    this.#child.stdout.setEncoding('utf8').on('data', (text: string) => this.#read(text));
    this.#child.once('close', () => {
      this.#fail(new Error('The search server stopped'));
      onStop();
    });
    this.#exited = new Promise((resolve) => this.#child.once('exit', () => resolve()).once('close', () => resolve()));
  }

  get pid(): number {
    return this.#child.pid ?? 0;
  }

  send(message: Record<string, unknown>): void {
    this.#child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  }

  async request(method: string, params: Record<string, unknown>, timeoutMs: number): Promise<unknown> {
    if (this.#failure) throw this.#failure;
    const id = ++this.#lastId;
    const answer = new Promise((resolve, reject) => this.#waiting.set(id, { resolve, reject }));
    const timer = setTimeout(() => this.#giveUp(id, method), timeoutMs);
    this.send({ id, method, params });
    try {
      return await answer;
    } finally {
      clearTimeout(timer);
      this.#waiting.delete(id);
    }
  }

  /** Asks the server to end by closing its input, then less and less kindly. */
  async close(): Promise<void> {
    this.#child.stdin.end();
    if (!(await this.#exitsWithin(GRACE_MS))) this.#child.kill('SIGTERM');
    if (!(await this.#exitsWithin(GRACE_MS))) this.#child.kill('SIGKILL');
    await this.#exitsWithin(GRACE_MS);
    this.#stopReading();
  }

  /** What the server started may hold its output open after it: `close` would wait for that program too. */
  #stopReading(): void {
    this.#child.stdout.destroy();
  }

  async #exitsWithin(delayMs: number): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), delayMs).unref();
    });
    const inTime = await Promise.race([this.#exited.then(() => true), late]);
    clearTimeout(timer);
    return inTime;
  }

  #giveUp(id: number, method: string): void {
    // The server is told to drop the call; MCP does not allow it for `initialize`.
    if (method !== 'initialize') this.send({ method: 'notifications/cancelled', params: { requestId: id } });
    this.#waiting.get(id)?.reject(new McpTimeout(`The search server took too long to answer ${method}`));
  }

  /** The first reason stays: a program that could not start is also said to have stopped. */
  #fail(error: Error): void {
    this.#failure ??= error;
    for (const { reject } of this.#waiting.values()) reject(this.#failure);
  }

  #read(text: string): void {
    const lines = (this.#unread + text).split('\n');
    this.#unread = lines.pop() ?? '';
    for (const line of lines) this.#take(line);
    if (this.#unread.length > MAX_MESSAGE_CHARS) {
      this.#unread = '';
      this.#child.kill('SIGKILL');
      this.#stopReading();
    }
  }

  #take(line: string): void {
    const message = messageIn(line);
    if (!message) return;
    if (message.method) this.#answer(message);
    else this.#settle(message);
  }

  #settle({ id, result, error }: Message): void {
    const waiting = this.#waiting.get(Number(id));
    if (error) waiting?.reject(new Error(error.message ?? 'The search server refused the call'));
    else waiting?.resolve(result);
  }

  /** A server may ask too. A notification, which has no id, waits for no answer. */
  #answer({ id, method }: Message): void {
    if (id === undefined) return;
    if (method === 'ping') this.send({ id, result: {} });
    else this.send({ id, error: { code: METHOD_NOT_FOUND, message: `Not offered here: ${method}` } });
  }
}

/** Null for a line that is no message: some servers also print their progress. */
function messageIn(line: string): Message | null {
  try {
    const message: unknown = JSON.parse(line);
    return typeof message === 'object' ? message : null;
  } catch {
    return null;
  }
}

function sharedEnvironment(): NodeJS.ProcessEnv {
  const shared = SHARED_ENVIRONMENT.map((name) => [name, process.env[name]] as const);
  return Object.fromEntries(shared.filter(([, value]) => value !== undefined)) as NodeJS.ProcessEnv;
}
