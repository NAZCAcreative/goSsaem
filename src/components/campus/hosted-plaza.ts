import { createClient } from '@/lib/supabase/client';
import type { PlazaArrivalEntrance } from '@/lib/campus/plaza-map';
import { encodeTravelPose, type PlazaAction, type PlazaEvent } from '@/lib/campus/plaza-protocol';

type Snapshot = Extract<PlazaEvent, { kind: 'snapshot' }>;
type Action = PlazaAction | { kind: 'join'; channel?: number; entrance?: PlazaArrivalEntrance } | { kind: 'snapshot'; after?: string };
type Reply = { status: number; kind?: undefined } | ({ status: number } & (Snapshot | { kind: 'full' }));

export async function requestHostedPlaza(owner: string, client: string, session: string | null, action: Action, signal: AbortSignal): Promise<Reply> {
  const payload = action.kind === 'pose' ? { ...action, pose: encodeTravelPose(action.pose) } : action;
  const { data, error, status } = await createClient().rpc('campus_plaza', {
    p_client: client, p_session: session, p_action: { ...payload, expectedOwner: owner },
  }).abortSignal(signal);
  if (error || !data) return { status: error?.code === '42501' ? 403 : status >= 400 ? status : 503 };
  return data as Reply;
}

// Every request can reach a different worker. The DB owns the session and the
// authoritative look, position and messages. Keep only a cursor and display diff here.
/** `channel`: the server the student asked for; without one the database seats them on the first server with room. */
export function subscribeHostedPlaza(owner: string, client: string, emit: (event: PlazaEvent) => void, retry: () => void, channel?: number, entrance?: PlazaArrivalEntrance) {
  const lifetime = new AbortController();
  let session: string | null = null, after: string | undefined;
  let known = new Map<string, string>(), servers = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  let reading = false;

  async function refresh() {
    if (reading || lifetime.signal.aborted) return;
    clearTimeout(timer);
    reading = true;
    try {
      const result = await requestHostedPlaza(owner, client, session, session ? { kind: 'snapshot', after } : { kind: 'join', channel, entrance },
        AbortSignal.any([lifetime.signal, AbortSignal.timeout(8000)]));
      if (lifetime.signal.aborted) return;
      if (result.kind === 'full') { emit({ kind: 'full' }); return; }
      if (result.status !== 200 || result.kind !== 'snapshot') { retry(); return; }
      const next = new Map(result.members.map(member => [member.id, JSON.stringify(member)]));
      if (!session) {
        session = result.session;
        emit(result);
      } else {
        for (const member of result.members) {
          if (known.get(member.id) !== next.get(member.id)) emit({ kind: 'member', member });
        }
        for (const id of known.keys()) if (!next.has(id)) emit({ kind: 'left', id });
        for (const message of result.messages) emit({ kind: 'message', message });
        // How full each server is, told again only when it changes.
        const counts = JSON.stringify(result.channels ?? []);
        if (result.channel && result.channels && counts !== servers) emit({ kind: 'servers', channel: result.channel, channels: result.channels });
        servers = counts;
      }
      known = next;
      after = result.messages.at(-1)?.id ?? after ?? '0';
      // Dormant tabs only renew their lease. Solo players check less often;
      // when a classmate joins, the stage interpolates between shared poses.
      timer = setTimeout(refresh, document.hidden ? 15000 : next.size > 1 ? 300 : 1200);
    } catch {
      if (!lifetime.signal.aborted) retry();
    } finally {
      reading = false;
    }
  }
  function visible() { if (!document.hidden) void refresh(); }
  document.addEventListener('visibilitychange', visible);
  void refresh();
  return {
    close() {
      lifetime.abort(); clearTimeout(timer);
      document.removeEventListener('visibilitychange', visible);
    },
  };
}
