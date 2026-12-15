import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

/** What the server answers at one path. */
export interface Served {
  status?: number;
  body?: string | Uint8Array;
  headers?: Record<string, string>;
  /** Run before the answer is sent, to change the world while a request is in flight. */
  beforeAnswer?: () => void;
}

export interface LocalServer {
  /** The server's address, without a trailing slash. */
  url: string;
  /** Replaces what a path answers, or serves it for the first time. */
  serve: (path: string, served: Served) => void;
  /** The paths asked for, in order. */
  requested: string[];
  close: () => Promise<void>;
}

/**
 * A real HTTP server on this machine, the network boundary a test cannot cross otherwise: Kasten's own
 * `fetch` reaches it as it would reach GitHub.
 */
/** On a free port unless one is named, as the e2e registry's address in the config is. */
export async function localServer(routes: Record<string, Served> = {}, port = 0): Promise<LocalServer> {
  const answers = new Map(Object.entries(routes));
  const HTTP_OK = 200;
  const requested: string[] = [];
  const server: Server = createServer((request, response) => {
    const path = request.url ?? '/';
    requested.push(path);
    const served = answers.get(path) ?? { status: 404, body: 'Not found' };
    served.beforeAnswer?.();
    response.writeHead(served.status ?? HTTP_OK, served.headers);
    response.end(served.body ?? '');
  });
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  const { port: bound } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${bound}`,
    serve: (path, served) => answers.set(path, served),
    requested,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
