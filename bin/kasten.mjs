#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  USAGE,
  addressOf,
  exitCodeOf,
  isPortFree,
  isSupportedNode,
  parseArguments,
  serverEnvironment,
} from './cli.mjs';

const PACKAGE_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = join(PACKAGE_ROOT, '.next', 'standalone', 'server.js');
const USAGE_ERROR = 2;

const [, , ...args] = process.argv;
process.exitCode = await main(args);

/** @param {string[]} args */
async function main(args) {
  const parsed = parseArguments(args);
  if (parsed.command === 'help') return say(USAGE);
  if (parsed.command === 'version') return say(packageVersion());
  if (parsed.command === 'error') return fail(`${parsed.message}\n\n${USAGE}`, USAGE_ERROR);
  if (!isSupportedNode(process.versions.node))
    return fail(`Kasten needs Node 26 or later; this is Node ${process.versions.node}.`);
  if (!existsSync(SERVER)) return fail('Kasten is not built: run `pnpm build` in its repository first.');
  if (!(await isPortFree(parsed.port)))
    return fail(`Port ${parsed.port} is taken. Start Kasten on another one: kasten --port ${parsed.port + 1}`);
  console.log(`Kasten: ${addressOf(parsed.port)} (Ctrl+C to stop)`);
  return runServer(serverEnvironment(process.env, parsed.port, process.cwd()));
}

/** @param {NodeJS.ProcessEnv} env */
function runServer(env) {
  const server = spawn(process.execPath, [SERVER], { env, stdio: 'inherit' });
  /** @type {NodeJS.Signals | null} */
  let passedOn = null;
  // Ctrl+C reaches both processes from the terminal; a `kill` reaches only this one, so it is passed on.
  for (const signal of /** @type {const} */ (['SIGINT', 'SIGTERM'])) {
    process.on(signal, () => {
      passedOn = signal;
      server.kill(signal);
    });
  }
  return new Promise((resolve) =>
    server.once('exit', (code, signal) => resolve(exitCodeOf({ code, signal }, passedOn))),
  );
}

function packageVersion() {
  return JSON.parse(readFileSync(join(PACKAGE_ROOT, 'package.json'), 'utf8')).version;
}

/** @param {string} text */
function say(text) {
  console.log(text);
  return 0;
}

/**
 * @param {string} text
 * @param {number} [code]
 */
function fail(text, code = 1) {
  console.error(text);
  return code;
}
