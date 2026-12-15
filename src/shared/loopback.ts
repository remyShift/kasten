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

/**
 * Whether a request may change something, judged on its Origin header. A browser sends Origin with
 * every cross-origin POST, so a page from another site (or another app on this machine) could
 * otherwise make the user's browser write into the vault. No Origin means no browser page sent it.
 */
export function isAllowedOrigin(origin: string | null, host: string | null): boolean {
  if (origin === null) return true;
  try {
    const url = new URL(origin);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      isLoopbackHost(url.host) &&
      url.host === host?.toLowerCase()
    );
  } catch {
    return false;
  }
}

/**
 * Whether a GET may make Kasten reach out to the network on its behalf: a page from another site can
 * send a GET with no Origin (an image, a link), so only Kasten's own pages, or the user typing the
 * address, count. A browser too old to send `Sec-Fetch-Site` is let through.
 */
export function isOwnPageRequest(secFetchSite: string | null): boolean {
  return secFetchSite === null || secFetchSite === 'same-origin' || secFetchSite === 'none';
}
