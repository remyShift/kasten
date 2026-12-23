import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectMcp, McpTimeout, type McpClient } from './mcp-client';

const fixture = (name: string) => fileURLToPath(new URL(`../../test/fixtures/mcp/${name}`, import.meta.url));
const officialServer = { command: process.execPath, args: [fixture('fake-search-server.mjs')] };
const rawServer = (...flags: string[]) => ({ command: process.execPath, args: [fixture('raw-server.mjs'), ...flags] });
const SOON_MS = 5000;

let client: McpClient | undefined;
afterEach(() => client?.close());

const isRunning = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};

describe('connectMcp', () => {
  it('calls a tool of a server built with the official SDK', async () => {
    client = await connectMcp(officialServer);
    const text = await client.callTool('search', { query: 'aggregates', limit: 5 }, SOON_MS);
    expect(text).toContain('Results for aggregates (limit 5)');
    expect(text).toContain('Knowledge/Blind spots.md');
  });

  it('says so when the program does not exist', async () => {
    await expect(connectMcp({ command: '/no/such/program', args: [] })).rejects.toThrow('ENOENT');
  });

  it('refuses a server that speaks a version it does not know', async () => {
    await expect(connectMcp(rawServer('--from-the-future'))).rejects.toThrow('2999-01-01');
  });

  it('reads past what a server prints beside its messages', async () => {
    client = await connectMcp(rawServer('--noisy'));
    await expect(client.callTool('any', {}, SOON_MS)).resolves.toBeTypeOf('string');
  });

  it('puts back together a character cut between two reads', async () => {
    client = await connectMcp(rawServer());
    await expect(client.callTool('accents', {}, SOON_MS)).resolves.toBe('Café');
  });

  it('answers a server that asks whether it is still there', async () => {
    client = await connectMcp(rawServer('--pings'));
    await expect(client.callTool('any', {}, SOON_MS)).resolves.toBe('{}');
  });

  it('throws what the server answers when it refuses a call', async () => {
    client = await connectMcp(rawServer());
    await expect(client.callTool('refuse', {}, SOON_MS)).rejects.toThrow('No such tool');
  });

  it('gives up on a call past its delay, and stays connected', async () => {
    client = await connectMcp({ ...officialServer, args: [...officialServer.args, '--slow'] });
    await expect(client.callTool('search', { query: 'a', limit: 1 }, 100)).rejects.toThrow(McpTimeout);
    expect(isRunning(client.pid)).toBe(true);
  });

  it('fails the call under way and tells its owner when the server stops', async () => {
    const stopped = vi.fn();
    client = await connectMcp(rawServer(), stopped);
    await expect(client.callTool('exit', {}, SOON_MS)).rejects.toThrow('stopped');
    expect(stopped).toHaveBeenCalledOnce();
    await expect(client.callTool('any', {}, SOON_MS)).rejects.toThrow('stopped');
  });

  it('stops a server that never ends its message', async () => {
    client = await connectMcp(rawServer());
    await expect(client.callTool('flood', {}, SOON_MS)).rejects.toThrow('stopped');
  });

  it('keeps the secrets of its own environment from the server', async () => {
    vi.stubEnv('SOME_API_KEY', 'secret');
    client = await connectMcp(rawServer());
    const names = (await client.callTool('environment', {}, SOON_MS)).split(' ');
    expect(names).toContain('PATH');
    expect(names).not.toContain('SOME_API_KEY');
    vi.unstubAllEnvs();
  });

  it('ends a server that ignores being asked to', async () => {
    client = await connectMcp(rawServer('--deaf'));
    await client.close();
    expect(isRunning(client.pid)).toBe(false);
  }, 10_000);

  it('does not wait for what a server started, which may outlive it', async () => {
    const onStop = vi.fn();
    client = await connectMcp(rawServer('--child'), onStop);
    await client.close();
    expect(isRunning(client.pid)).toBe(false);
    await vi.waitFor(() => expect(onStop).toHaveBeenCalledOnce());
  });

  it('stops a server that never ends its message, whatever it started', async () => {
    client = await connectMcp(rawServer('--child'));
    await expect(client.callTool('flood', {}, SOON_MS)).rejects.toThrow('The search server stopped');
  });
});
