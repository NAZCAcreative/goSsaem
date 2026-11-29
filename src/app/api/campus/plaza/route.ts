import { allowCampusPreviewOnServer } from '@/lib/school-flags';
import { readSchoolIdentity } from '@/lib/school-identity';
import { isPlazaToken, plazaRoom } from '@/lib/campus/plaza-server';
import type { PlazaEvent } from '@/lib/campus/plaza-protocol';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store, no-transform' };

async function studentSession() {
  if (!allowCampusPreviewOnServer()) return new Response(null, { status: 404, headers });
  const identity = await readSchoolIdentity();
  if (identity.kind === 'student') return identity.student;
  return new Response(null, { status: identity.kind === 'error' ? 503 : identity.kind === 'wrong-role' ? 403 : 401, headers });
}

export async function GET(request: Request) {
  const student = await studentSession();
  if (student instanceof Response) return student;
  const studentId = student.id;
  const client = new URL(request.url).searchParams.get('client');
  if (!isPlazaToken(client)) return new Response(null, { status: 400, headers });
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
        session = await room.join(student, client, (event: PlazaEvent) => send('data: ' + JSON.stringify(event) + '\n\n'), finish);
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
  if (!body || !isPlazaToken(body.client) || !isPlazaToken(body.session)) return new Response(null, { status: 400, headers });
  const room = await plazaRoom();
  const result = await room.act(student.id, body.client, body.session, body);
  return Response.json('message' in result ? { message: result.message } : {}, { status: result.status, headers });
}
