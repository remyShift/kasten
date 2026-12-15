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

/**
 * The body, or null when the address is not allowed, cannot be reached, answers an error, redirects to
 * an address not allowed, or sends more than `maxBytes`.
 */
export async function fetchBytes(address: string, maxBytes: number, timeoutMs: number): Promise<Uint8Array | null> {
  if (!isAllowedAddress(address)) return null;
  try {
    const response = await fetch(address, { signal: AbortSignal.timeout(timeoutMs), redirect: 'follow' });
    if (!response.ok || !response.body || !isAllowedAddress(response.url || address)) return null;
    return await readAtMost(response.body, maxBytes);
  } catch {
    return null;
  }
}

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
