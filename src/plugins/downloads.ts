import { isLoopbackHost } from '@/shared/loopback';

/**
 * Kasten's only requests of its own: the registry's index and the archives it lists (ADR 0033). What
 * they bring is checked against the index's hash, not trusted for the host it came from.
 */

/** `https`, or plain `http` to this machine alone, for a registry served in tests. */
export function isAllowedAddress(address: string): boolean {
  try {
    const url = new URL(address);
    return url.protocol === 'https:' || (url.protocol === 'http:' && isLoopbackHost(url.host));
  } catch {
    return false;
  }
}

/** GitHub serves a release asset after one redirect; a chain longer than this goes nowhere useful. */
const MAX_REDIRECTS = 5;

/**
 * The body, or null when the address is not allowed, cannot be reached, answers an error, redirects to
 * an address not allowed, or sends more than `maxBytes`.
 */
export async function fetchBytes(address: string, maxBytes: number, timeoutMs: number): Promise<Uint8Array | null> {
  try {
    const response = await followAllowed(address, AbortSignal.timeout(timeoutMs));
    if (!response?.ok || !response.body) return null;
    return await readAtMost(response.body, maxBytes);
  } catch {
    return null;
  }
}

/** Redirects are followed by hand, so that no request ever goes to an address the rule refuses. */
async function followAllowed(address: string, signal: AbortSignal): Promise<Response | null> {
  let next = address;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isAllowedAddress(next)) return null;
    const response = await fetch(next, { signal, redirect: 'manual' });
    const location = response.headers.get('location');
    if (!isRedirect(response.status) || !location) return response;
    await response.body?.cancel();
    next = new URL(location, next).href;
  }
  return null;
}

// A 3xx with a Location header; 304 and 300 carry none.
const REDIRECTION_FIRST = 300;
const REDIRECTION_LAST = 399;
const isRedirect = (status: number) => status >= REDIRECTION_FIRST && status <= REDIRECTION_LAST;

async function readAtMost(body: ReadableStream<Uint8Array>, maxBytes: number): Promise<Uint8Array | null> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    length += read.value.length;
    if (length > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(read.value);
  }
  return new Uint8Array(Buffer.concat(chunks));
}
