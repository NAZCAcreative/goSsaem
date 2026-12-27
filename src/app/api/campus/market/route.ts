import { tradeActions } from '@/lib/campus/avatar-wardrobe';
import { readSchoolIdentity } from '@/lib/school-identity';
import { allowCampusPreviewOnServer } from '@/lib/school-flags';
import { accountAvatar } from '@/lib/server/student-avatar';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };
const json = (value: unknown, status = 200) => Response.json(value, { status, headers });
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;

async function studentSession() {
  const identity = await readSchoolIdentity();
  return identity.kind === 'student' ? identity.student :
    json({ message: '학생 로그인 상태를 확인해 주세요.' }, identity.kind === 'guest' ? 401 : identity.kind === 'error' ? 503 : 403);
}

export async function GET() {
  const student = await studentSession();
  if (student instanceof Response) return student;
  const db = await createClient();
  const { data, error } = await db.rpc('avatar_market');
  return error ? json({ message: '장터를 불러오지 못했어요.' }, 503) : json(data);
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).protocol + '//' + request.headers.get('host')) return json({}, 403);
  if (!request.headers.get('content-type')?.includes('application/json')) return json({}, 415);
  const student = await studentSession();
  if (student instanceof Response) return student;
  const body = await request.json().catch(() => null);
  if (body?.expectedOwner !== undefined && body.expectedOwner !== student.id) return json({message:'로그인 계정이 변경되었어요. 상점을 다시 열어 주세요.'}, 409);
  if (!body || !tradeActions.includes(body.action) || typeof body.target !== 'string' || body.target.length > 80 ||
      typeof body.requestId !== 'string' || !uuid.test(body.requestId) ||
      // A listing or an instance is named by its id; anything else can never succeed, so it is not worth a retry.
      (['list','cancel','buy'].includes(body.action) && !uuid.test(body.target)) ||
      (body.action === 'list' && (!Number.isSafeInteger(body.price) || body.price < 1 || body.price > 2147483647))) {
    return json({ message: '거래 대상과 코인 가격을 확인해 주세요.' }, 400);
  }
  const db = await createClient();
  const { data, error } = await db.rpc('avatar_trade', {
    p_action: body.action, p_target: body.target, p_request: body.requestId,
    p_price: body.action === 'list' ? body.price : null,
  });
  if (error) {
    if (['42501','P0001','22023'].includes(error.code) && /^[가-힣]/.test(error.message)) return json({message:error.message}, 409);
    return json({ message: '거래 결과를 확인하지 못했어요. 같은 버튼으로 다시 시도해 주세요.' }, 503);
  }
  if (allowCampusPreviewOnServer() && ['list','buy','official'].includes(body.action)) {
    try {
      const equipped = await accountAvatar(student.id);
      const { syncActivePlazaLook } = await import('@/lib/campus/plaza-server');
      if (equipped) await syncActivePlazaLook(student.id, equipped.look, equipped.updatedAt);
    } catch {
      // The client's next plaza heartbeat reads the committed revision.
    }
  }
  return json(data);
}
