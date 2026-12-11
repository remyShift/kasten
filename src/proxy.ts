import { NextResponse, type NextRequest } from 'next/server';
import { isLoopbackHost } from '@/shared/loopback';

/** The app only answers requests addressed to this machine (see ADR 0005). */
export function proxy(request: NextRequest) {
  if (!isLoopbackHost(request.headers.get('host'))) {
    return new NextResponse('Forbidden', { status: 403 });
  }
  return NextResponse.next();
}
