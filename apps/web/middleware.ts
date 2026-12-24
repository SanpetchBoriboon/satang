import { NextResponse, type NextRequest } from 'next/server';

/**
 * Tells the API the visitor's address for rate limiting. Fly sets Fly-Client-IP itself, so visitors
 * cannot forge it; any X-Client-IP they send is discarded.
 */
export function middleware(request: NextRequest) {
  const headers = new Headers(request.headers);
  const ip = request.headers.get('fly-client-ip');
  if (ip) headers.set('x-client-ip', ip);
  else headers.delete('x-client-ip');
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: '/api/:path*' };
