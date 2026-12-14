import { createServer } from 'node:net';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PORT, isPortFree, isSupportedNode, parseArguments, serverEnvironment } from './cli.mjs';

describe('parseArguments', () => {
  it('starts on the default port when given nothing', () => {
    expect(parseArguments([])).toEqual({ command: 'start', port: DEFAULT_PORT });
  });

  it('takes the port after --port, or joined to it', () => {
    expect(parseArguments(['--port', '4000'])).toEqual({ command: 'start', port: 4000 });
    expect(parseArguments(['--port=4001'])).toEqual({ command: 'start', port: 4001 });
  });

  it('refuses a port that is not a whole number between 1 and 65535', () => {
    for (const port of ['abc', '0', '65536', '30.5', '']) {
      expect(parseArguments(['--port', port])).toMatchObject({ command: 'error' });
    }
    expect(parseArguments(['--port'])).toMatchObject({ command: 'error' });
  });

  it('answers --help and --version, in short or long form', () => {
    expect(parseArguments(['--help'])).toEqual({ command: 'help' });
    expect(parseArguments(['-h'])).toEqual({ command: 'help' });
    expect(parseArguments(['--version'])).toEqual({ command: 'version' });
    expect(parseArguments(['-v'])).toEqual({ command: 'version' });
  });

  it('names an option it does not know', () => {
    expect(parseArguments(['--host', '0.0.0.0'])).toEqual({ command: 'error', message: 'Unknown option: --host' });
  });
});

describe('serverEnvironment', () => {
  it('runs the production server on this machine and the chosen port, whatever the environment says (ADR 0005)', () => {
    const env = serverEnvironment(
      { NODE_ENV: 'development', HOSTNAME: '0.0.0.0', PORT: '80', KASTEN_CONFIG: '/tmp/config.json' },
      4000,
    );
    expect(env).toEqual({
      HOSTNAME: '127.0.0.1',
      PORT: '4000',
      NODE_ENV: 'production',
      KASTEN_CONFIG: '/tmp/config.json',
    });
  });
});

describe('isSupportedNode', () => {
  it('accepts Node 26 and later only', () => {
    expect(isSupportedNode('26.0.0')).toBe(true);
    expect(isSupportedNode('27.2.1')).toBe(true);
    expect(isSupportedNode('25.9.0')).toBe(false);
  });
});

describe('isPortFree', () => {
  it('tells a taken port from a free one', async () => {
    const taken = createServer();
    await new Promise<void>((resolve) => taken.listen(0, '127.0.0.1', resolve));
    const address = taken.address();
    if (address === null || typeof address === 'string') throw new Error('no port');
    expect(await isPortFree(address.port)).toBe(false);
    await new Promise((resolve) => taken.close(resolve));
    expect(await isPortFree(address.port)).toBe(true);
  });
});
