import { NextResponse, type NextRequest } from 'next/server';
import { isAllowedOrigin, isLoopbackHost } from '@/shared/loopback';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** The app only answers requests addressed to this machine (see ADR 0005), and only changes things for its own pages. */
export function proxy(request: NextRequest) {
  const host = request.headers.get('host');
  if (!isLoopbackHost(host)) {
    return new NextResponse('Forbidden', { status: 403 });
  }
  // Next's router answers 500 in production to a path it cannot decode: refuse it here as the client error it is.
  try {
    decodeURIComponent(request.nextUrl.pathname);
  } catch {
    return new NextResponse('Bad Request', { status: 400 });
  }
  if (!SAFE_METHODS.has(request.method) && !isAllowedOrigin(request.headers.get('origin'), host)) {
    return new NextResponse('Forbidden', { status: 403 });
  }
  return NextResponse.next();
}
