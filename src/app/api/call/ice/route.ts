import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** How long one set of relay credentials works: longer than any lesson, short enough that a copied set is soon useless. */
const TTL_SECONDS = 4 * 60 * 60;
type Ice = { urls: string | string[]; username?: string; credential?: string };

/**
 * The relay servers a video call may use when two browsers cannot reach each other directly (a strict firewall, some
 * mobile networks). Only a signed-in person is told, and the relay's own key never leaves the server: what is handed
 * out is a short-lived name and password made for this request.
 *
 * Set up one of these on the server:
 * - Cloudflare: CLOUDFLARE_TURN_KEY_ID and CLOUDFLARE_TURN_API_TOKEN (the key's id and its secret).
 * - Any other relay with a fixed login: TURN_URLS (comma separated), TURN_USERNAME, TURN_CREDENTIAL.
 * With neither, the list is empty and calls are made directly, as before.
 * `policy` is 'relay' when the administrators chose that every call goes through the relay; it is only ever said
 * together with a relay to use, so a call is never left without a path.
 */
export async function GET() {
  const none = (status = 200) => NextResponse.json({ iceServers: [] as Ice[] }, { status, headers: { 'Cache-Control': 'private, no-store' } });
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return none(401);
  // The administrators' choice: direct only (no relay is handed out), relay only, or direct with the relay as the way out.
  const { data: chosen } = await db.rpc('call_relay_mode');
  const mode = chosen === 'direct' || chosen === 'relay' ? chosen : 'auto';
  if (mode === 'direct') return none();
  const policy = mode === 'relay' ? 'relay' : 'all';
  const keyId = process.env.CLOUDFLARE_TURN_KEY_ID, token = process.env.CLOUDFLARE_TURN_API_TOKEN;
  if (keyId && token) {
    try {
      const made = await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/' + encodeURIComponent(keyId) + '/credentials/generate-ice-servers', {
        method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: TTL_SECONDS }), cache: 'no-store', signal: AbortSignal.timeout(6000),
      });
      if (!made.ok) return none();
      const told = (await made.json()) as { iceServers?: unknown };
      const list = (Array.isArray(told.iceServers) ? told.iceServers : told.iceServers ? [told.iceServers] : []) as Ice[];
      const iceServers = list.map(server => ({ ...server, urls: (Array.isArray(server.urls) ? server.urls : [server.urls]).filter(url => typeof url === 'string' && /^(stun|turn|turns):/.test(url) && !/:53(\?|$)/.test(url)) })).filter(server => server.urls.length);
      return NextResponse.json({ iceServers, ttl: TTL_SECONDS, policy: iceServers.some(server => server.username) ? policy : 'all' }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch { return none(); }
  }
  const urls = (process.env.TURN_URLS ?? '').split(',').map(url => url.trim()).filter(url => /^(turn|turns):/.test(url));
  if (urls.length && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
    return NextResponse.json({ iceServers: [{ urls, username: process.env.TURN_USERNAME, credential: process.env.TURN_CREDENTIAL }], ttl: TTL_SECONDS, policy }, { headers: { 'Cache-Control': 'private, no-store' } });
  }
  return none();
}
