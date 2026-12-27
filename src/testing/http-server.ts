import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface Served {
  status?: number;
  body?: string | Uint8Array;
  headers?: Record<string, string>;
  beforeAnswer?: () => void;
}

export interface LocalServer {
  url: string;
  serve: (path: string, served: Served) => void;
  requested: string[];
  close: () => Promise<void>;
}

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
