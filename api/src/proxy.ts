import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { addCorsHeaders, getAllowedCorsOrigin } from './cors';

// Next.js 16.5 Proxy runs before Route Handlers, so one /api matcher covers all routes and preflight.
export function proxy(request: NextRequest): NextResponse {
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.next();
  }

  const allowedOrigin = getAllowedCorsOrigin(request.headers.get('origin'));
  if (request.method === 'OPTIONS') {
    const response = new NextResponse(null, { status: 204 });
    return allowedOrigin ? addCorsHeaders(response, allowedOrigin) : response;
  }

  const response = NextResponse.next();
  return allowedOrigin ? addCorsHeaders(response, allowedOrigin) : response;
}

export const config = {
  matcher: '/api/:path*',
};
