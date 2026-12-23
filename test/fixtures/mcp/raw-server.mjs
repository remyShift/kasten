// An MCP server written by hand, for what the official one never does: each flag is one way to misbehave.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

const has = (flag) => process.argv.includes(flag);
const send = (message) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
const text = (value) => ({ content: [{ type: 'text', text: value }] });
/** The call held until the client answers the ping sent meanwhile. */
let held;

if (has('--deaf')) {
  process.on('SIGTERM', () => {});
  setInterval(() => {}, 1000);
}

if (has('--child')) {
  // Outlives the server with its output open, as what a wrapper script started may do.
  const [idle, output] = [['-e', 'setTimeout(() => {}, 12_000)'], ['ignore', 'inherit', 'ignore']];
  spawn(process.execPath, idle, { stdio: output }).unref();
}

const answers = {
  initialize: ({ id }) => {
    if (has('--noisy')) process.stdout.write('Loading the model...\n');
    send({ id, result: { protocolVersion: has('--from-the-future') ? '2999-01-01' : '2025-06-18', capabilities: {} } });
  },
  'tools/call': ({ id, params }) => {
    if (params.name === 'exit') process.exit(1);
    if (params.name === 'refuse') return send({ id, error: { code: -32602, message: 'No such tool' } });
    if (params.name === 'environment') return send({ id, result: text(Object.keys(process.env).join(' ')) });
    if (params.name === 'flood') return process.stdout.write('x'.repeat(11 * 1024 * 1024));
    if (params.name === 'accents') return sendInTwo({ id, result: text('Café') });
    if (has('--pings')) {
      held = id;
      return send({ id: 'ping-1', method: 'ping' });
    }
    send({ id, result: text('done') });
  },
};

/** Cut in the middle of the `é`, as a pipe may. */
function sendInTwo(message) {
  const bytes = Buffer.from(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  const middle = bytes.indexOf(0xc3) + 1;
  process.stdout.write(bytes.subarray(0, middle));
  setTimeout(() => process.stdout.write(bytes.subarray(middle)), 50);
}

createInterface({ input: process.stdin }).on('line', (line) => {
  const message = JSON.parse(line);
  if (message.id === 'ping-1') send({ id: held, result: text(JSON.stringify(message.result)) });
  answers[message.method]?.(message);
});
