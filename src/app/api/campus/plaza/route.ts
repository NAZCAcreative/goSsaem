import { campusPlazaBackend } from '@/lib/school-flags';
import { readSchoolIdentity } from '@/lib/school-identity';
import { isPlazaArrivalEntrance } from '@/lib/campus/plaza-map';
import { isPlazaToken, type PlazaEvent } from '@/lib/campus/plaza-protocol';
import { createClient } from '@/lib/supabase/server';
import { accountAvatar, persistStudentLook } from '@/lib/server/student-avatar';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store, no-transform' };

async function studentSession() {
  if (!campusPlazaBackend()) return new Response(null, { status: 404, headers });
  const identity = await readSchoolIdentity();
  if (identity.kind === 'student') return identity.student;
  return new Response(null, { status: identity.kind === 'error' ? 503 : identity.kind === 'wrong-role' ? 403 : 401, headers });
}

export async function GET(request: Request) {
  const student = await studentSession();
  if (student instanceof Response) return student;
  if (campusPlazaBackend() === 'supabase') return new Response(null, { status: 405, headers: { ...headers, Allow: 'POST' } });
  const studentId = student.id;
  const { searchParams } = new URL(request.url);
  const client = searchParams.get('client');
  const from = searchParams.get('entrance');
  const entrance = isPlazaArrivalEntrance(from) ? from : undefined;
  if (!isPlazaToken(client)) return new Response(null, { status: 400, headers });
  const { plazaRoom } = await import('@/lib/campus/plaza-server');
  const room = await plazaRoom();
  const encoder = new TextEncoder();
  let session: string | null = null;
  let pulse: ReturnType<typeof setInterval> | undefined;
  let finished = false;
  let sink: ReadableStreamDefaultController<Uint8Array>;
  function finish() {
    if (finished) return;
    finished = true;
    clearInterval(pulse);
    request.signal.removeEventListener('abort', finish);
    if (session) room.leave(studentId, client!, session);
    try { sink.close(); } catch { /* The browser already closed this stream. */ }
  }
  function send(data: string) {
    if (finished) return;
    try { sink.enqueue(encoder.encode(data)); } catch { finish(); }
  }
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      sink = controller;
      request.signal.addEventListener('abort', finish, { once: true });
      if (request.signal.aborted) { finish(); return; }
      send('retry: 1500\n\n');
      try {
        const equipped = await accountAvatar(student.id);
        session = await room.join(student, client, (event: PlazaEvent) => send('data: ' + JSON.stringify(event) + '\n\n'), finish, equipped, entrance);
        if (!session) return;
        if (finished) { room.leave(student.id, client, session); return; }
        pulse = setInterval(() => {
          if (session && room.active(student.id, client, session)) send(': heartbeat\n\n');
          else finish();
        }, 15000);
      } catch (error) { finish(); throw error; }
    },
    cancel: finish,
  });
  return new Response(stream, { headers: { ...headers, 'Content-Type': 'text/event-stream; charset=utf-8', 'X-Accel-Buffering': 'no' } });
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).protocol + '//' + request.headers.get('host')) return new Response(null, { status: 403, headers });
  const student = await studentSession();
  if (student instanceof Response) return student;
  if (!request.headers.get('content-type')?.includes('application/json')) return new Response(null, { status: 415, headers });
  let raw: string;
  try { raw = await request.text(); } catch (error) {
    const interrupted = error instanceof Error && (error.name === 'AbortError' || ('code' in error && error.code === 'ECONNRESET'));
    if (request.signal.aborted || interrupted) return new Response(null, { status: 204, headers });
    throw error;
  }
  if (raw.length > 4096) return new Response(null, { status: 413, headers });
  let body;
  try { body = JSON.parse(raw); } catch { return new Response(null, { status: 400, headers }); }
  if (!body || !isPlazaToken(body.client)) return new Response(null, { status: 400, headers });
  if (body.expectedOwner !== undefined && body.expectedOwner !== student.id) return new Response(null, { status: 403, headers });
  if (campusPlazaBackend() === 'supabase') {
    const { client, session, ...action } = body;
    if (action.kind !== 'join' && !isPlazaToken(session)) return new Response(null, { status: 400, headers });
    const db = await createClient();
    const { data, error } = await db.rpc('campus_plaza', { p_client: client, p_session: session ?? null, p_action: action });
    if (error || !data || typeof data !== 'object' || !('status' in data)) {
      return new Response(null, { status: error?.code === '42501' ? 403 : 503, headers });
    }
    return Response.json(data, { status: Number(data.status), headers });
  }
  if (!isPlazaToken(body.session)) return new Response(null, { status: 400, headers });
  const { plazaRoom } = await import('@/lib/campus/plaza-server');
  const room = await plazaRoom();
  if (body.kind === 'heartbeat' && room.active(student.id, body.client, body.session)) {
    room.syncProfile(student);
    const equipped = await accountAvatar(student.id);
    if (equipped) room.syncLook(student.id, equipped.look, equipped.updatedAt);
  }
  if (body.kind === 'equip' && body.instanceId != null && !isPlazaToken(body.instanceId)) return new Response(null, { status: 400, headers });
  const result = await room.act(student.id, body.client, body.session, body, look => persistStudentLook(look, body.instanceId ?? null))
    .catch(error => {
      if (body.kind === 'equip') return { status: 409 };
      throw error;
    });
  return Response.json('message' in result ? { message: result.message } : {}, { status: result.status, headers });
}
