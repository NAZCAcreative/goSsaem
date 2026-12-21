import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { teacherLoginNext } from '@/lib/auth-redirect';
import { TeacherWorld } from '@/components/features/teacher/TeacherWorld';
import { teacherPlaces } from '@/lib/campus/teacher-world';
import { sitePlacesOnServer } from '@/lib/server/site-places';

export default async function TeacherWorldPage({ searchParams }: {
  searchParams: Promise<{ place?: string | string[]; from?: string | string[] }>;
}) {
  const { place: selected, from: door } = await searchParams;
  const place = selected === undefined ? teacherPlaces[0] : teacherPlaces.find(item => item.id === selected);
  if (!place) notFound();
  const login = teacherLoginNext('/teacher/world?place=' + place.id);
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) redirect(login);
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect(login);
  const { data: profile } = await db.from('profiles').select('role, name').eq('id', user.id).single();
  if (profile?.role !== 'teacher') redirect(login);
  // Put away by the administrators: the address leads home instead.
  if (!(await sitePlacesOnServer()).teacherWorld) redirect('/teacher/home');
  const from = teacherPlaces.find(item => item.id === door)?.id;
  return <TeacherWorld key={user.id} owner={user.id} name={profile.name} place={place} from={from} />;
}
