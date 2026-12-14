import { createServer } from 'node:net';
import { constants } from 'node:os';
import { resolve } from 'node:path';

/** Clear of the 3000 that `next dev` and most local tools take first. */
export const DEFAULT_PORT = 3141;
const MAX_PORT = 65535;
const MIN_NODE_MAJOR = 26;
// The site is for this machine alone (ADR 0005): no option and no environment variable moves it elsewhere.
const LOOPBACK = '127.0.0.1';
const PATH_VARIABLES = ['KASTEN_CONFIG', 'KASTEN_CACHE_DIR', 'KASTEN_DATA_DIR'];
const SIGNAL_EXIT_BASE = 128;

export const USAGE = `Usage: kasten [--port <number>]

Starts Kasten on http://${LOOPBACK}:<port> (default ${DEFAULT_PORT}) and keeps it running until Ctrl+C.

Options:
  --port <number>  the port to listen on
  -h, --help       show this help
  -v, --version    show the version

The config is read from ~/.config/kasten/config.json, or the file KASTEN_CONFIG names.`;

/**
 * @param {string[]} args the command line after `kasten`
 * @returns {{ command: 'start', port: number } | { command: 'help' } | { command: 'version' } | { command: 'error', message: string }}
 */
export function parseArguments(args) {
  let port = DEFAULT_PORT;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index] ?? '';
    if (arg === '-h' || arg === '--help') return { command: 'help' };
    if (arg === '-v' || arg === '--version') return { command: 'version' };
    const joined = arg.startsWith('--port=');
    if (arg !== '--port' && !joined) return { command: 'error', message: `Unknown option: ${arg}` };
    const value = joined ? arg.slice('--port='.length) : args[++index];
    const parsed = portFrom(value);
    if (parsed === null) return { command: 'error', message: `--port needs a whole number from 1 to ${MAX_PORT}` };
    port = parsed;
  }
  return { command: 'start', port };
}

/**
 * @param {NodeJS.ProcessEnv} env
 * @param {number} port
 * @param {string} cwd the folder the command runs in
 */
export function serverEnvironment(env, port, cwd) {
  // Next's standalone server moves into its own folder before it starts, where a relative path would land.
  const paths = PATH_VARIABLES.filter((name) => env[name] !== undefined).map((name) => [
    name,
    resolve(cwd, env[name] ?? ''),
  ]);
  return { ...env, ...Object.fromEntries(paths), HOSTNAME: LOOPBACK, PORT: String(port), NODE_ENV: 'production' };
}

/**
 * A signal this command passed on is the user's stop; any other one ended the server, and a shell reads 128 + its
 * number as that.
 * @param {{ code: number | null, signal: NodeJS.Signals | null }} exit
 * @param {NodeJS.Signals | null} passedOn
 */
export function exitCodeOf({ code, signal }, passedOn) {
  if (code !== null) return code;
  if (signal === null || signal === passedOn) return 0;
  return SIGNAL_EXIT_BASE + constants.signals[signal];
}

/** @param {string} version as `process.versions.node` gives it */
export function isSupportedNode(version) {
  return Number(version.split('.')[0]) >= MIN_NODE_MAJOR;
}

/** @param {number} port */
export function isPortFree(port) {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once('error', () => resolve(false));
    probe.listen(port, LOOPBACK, () => probe.close(() => resolve(true)));
  });
}

export function addressOf(/** @type {number} */ port) {
  return `http://${LOOPBACK}:${port}`;
}

/** @param {string | undefined} value */
function portFrom(value) {
  if (value === undefined || !/^\d+$/.test(value)) return null;
  const port = Number(value);
  return port >= 1 && port <= MAX_PORT ? port : null;
}
