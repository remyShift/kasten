const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Whether a Host header names this machine. Requests with any other Host are refused:
 * the vault must not be readable from the network, and checking Host also defeats DNS rebinding.
 */
export function isLoopbackHost(host: string | null): boolean {
  if (!host) return false;
  const name = host.toLowerCase().replace(/:\d+$/, '');
  return LOOPBACK.has(name);
}
