import { NextResponse, type NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * The country the request came from, as the hosting edge reports it, so a sign-up form can pre-select it.
 * Nothing is stored and no address is read here: only the two-letter code the edge already worked out.
 */
export function GET(request: NextRequest) {
  const code = (request.headers.get('x-vercel-ip-country') ?? request.headers.get('cf-ipcountry') ?? '').toUpperCase();
  return NextResponse.json({ country: /^[A-Z]{2}$/.test(code) && code !== 'XX' ? code : '' }, { headers: { 'Cache-Control': 'private, no-store' } });
}
