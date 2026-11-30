import { readSchoolIdentity } from '@/lib/school-identity';
import { currentStudentLook, getStudentWardrobe } from '@/lib/server/student-avatar';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  const identity = await readSchoolIdentity();
  if (identity.kind !== 'student') {
    return new Response(null, { status: identity.kind === 'error' ? 503 : identity.kind === 'guest' ? 401 : 403, headers });
  }
  try {
    const wardrobe = new URL(request.url).searchParams.get('view') === 'wardrobe';
    return Response.json(wardrobe ? await getStudentWardrobe() : await currentStudentLook(identity.student.id), { headers });
  } catch {
    return Response.json({ message: '옷장을 불러오지 못했어요.' }, { status: 503, headers });
  }
}
