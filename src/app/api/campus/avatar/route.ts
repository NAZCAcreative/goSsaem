import { readSchoolIdentity } from '@/lib/school-identity';
import { currentStudentLook, getStudentWardrobe, plazaCharacterLooks, studentCharacterLook } from '@/lib/server/student-avatar';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  const identity = await readSchoolIdentity();
  if (identity.kind !== 'student') {
    return new Response(null, { status: identity.kind === 'error' ? 503 : identity.kind === 'guest' ? 401 : 403, headers });
  }
  try {
    const view = new URL(request.url).searchParams.get('view'), wardrobe = view === 'wardrobe';
    if (view === 'characters') {
      const ids = (new URL(request.url).searchParams.get('ids') ?? '').split(',').filter(id => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)).slice(0, 80);
      return Response.json(await plazaCharacterLooks(ids), { headers });
    }
    if (view === 'character') return Response.json(await studentCharacterLook(identity.student.id), { headers });
    return Response.json(wardrobe ? await getStudentWardrobe() : await currentStudentLook(identity.student.id), { headers });
  } catch {
    return Response.json({ message: '옷장을 불러오지 못했어요.' }, { status: 503, headers });
  }
}
