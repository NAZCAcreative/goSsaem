import { explain } from './errors';
import { createClient } from '@/lib/supabase/client';
import type { Database, Json } from '@/types/database.generated';
import { z } from 'zod';

export type TeacherLessonRow = {
  id: string;
  teacherId: string;
  type: 'group' | '1on1' | 'free_trial';
  category: string;
  language: string;
  supportedLanguages: string[];
  imageUrl: string | null;
  videoUrl: string | null;
  title: string;
  level: string | null;
  price: number;
  currency: string;
  capacity: number;
  description: string | null;
  isPublished: boolean;
  schedulingMode: 'fixed' | 'request';
  durationMinutes: number;
  availability: { weekday: number; start: string; end: string }[];
};

const LESSON_SELECT = 'id, teacher_id, type, category, language, supported_languages, image_url, video_url, title, level, price, currency, capacity, description, is_published, scheduling_mode, duration_minutes, availability';

function toLessonRow(row: {
  id: string;
  teacher_id: string;
  type: 'group' | '1on1' | 'free_trial';
  category: string;
  language?: string | null;
  supported_languages?: string[] | null;
  image_url?: string | null;
  video_url?: string | null;
  title: string;
  level: string | null;
  price: number;
  currency: string;
  capacity: number;
  description: string | null;
  is_published: boolean;
  scheduling_mode: string;
  duration_minutes: number;
  availability: Json;
}): TeacherLessonRow {
  return {
    id: row.id,
    teacherId: row.teacher_id,
    type: row.type,
    category: row.category,
    language: row.language ?? '한국어',
    supportedLanguages: Array.isArray(row.supported_languages) && row.supported_languages.length > 0 ? row.supported_languages : ['한국어'],
    imageUrl: row.image_url ?? null,
    videoUrl: row.video_url ?? null,
    title: row.title,
    level: row.level,
    price: row.price,
    currency: row.currency,
    capacity: row.capacity,
    description: row.description,
    isPublished: row.is_published,
    schedulingMode: z.enum(['fixed','request']).parse(row.scheduling_mode),
    durationMinutes: row.duration_minutes,
    availability: z.array(z.object({weekday:z.number().int().min(0).max(6),start:z.string(),end:z.string()})).parse(row.availability),
  };
}

export async function getTeacherLesson(id: string): Promise<TeacherLessonRow | null> {
  const supabase = createClient();
  const { data, error } = await supabase.from('teacher_lessons').select(LESSON_SELECT).eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toLessonRow(data) : null;
}

/** How a teacher's lessons are looked through: a page of them, with how many there are in all. */
export type LessonFind = { page?: number; size?: number; type?: string; /** Part of a lesson's name. */ search?: string;
  /** The lessons the teacher put away, instead of the ones in use. */ archived?: boolean; /** On sale or not; both when left out. */ state?: 'on' | 'off'; sort?: 'new' | 'name' };
export async function findMyLessons(teacherId: string, find: LessonFind = {}): Promise<{ rows: TeacherLessonRow[]; total: number }> {
  const { page = 1, size = 20, type = '', search = '', archived = false, state, sort = 'new' } = find;
  let query = createClient().from('teacher_lessons').select(LESSON_SELECT, { count: 'exact' })
    .eq('teacher_id', teacherId).in('type', type ? [type as TeacherLessonRow['type']] : ['group', '1on1', 'free_trial']);
  query = archived ? query.not('archived_at', 'is', null) : query.is('archived_at', null);
  if (state) query = query.eq('is_published', state === 'on');
  const word = search.trim().replace(/[\\%_]/g, '\\$&');
  if (word) query = query.ilike('title', `%${word}%`);
  query = sort === 'name' ? query.order('title').order('id') : query.order('created_at', { ascending: false }).order('id');
  const { data, error, count } = await query.range((page - 1) * size, page * size - 1);
  if (error) throw new Error(error.message);
  return { rows: (data ?? []).map(toLessonRow), total: count ?? 0 };
}
export async function listMyLessons(teacherId: string, page = 1, type = '', /** Part of a lesson's name. */ search = '', size = 20, /** The lessons the teacher put away, instead of the ones in use. */ archived = false): Promise<TeacherLessonRow[]> {
  return (await findMyLessons(teacherId, { page, type, search, size, archived })).rows;
}

export type CreateTeacherLessonInput = {
  teacherId: string;
  type: 'group' | '1on1' | 'free_trial';
  category: string;
  language?: string;
  supportedLanguages?: string[];
  imageUrl?: string | null;
  videoUrl?: string | null;
  title: string;
  level: string | null;
  price: number;
  capacity: number;
  description: string | null;
  scheduledAt: string | null;
  schedulingMode: 'fixed' | 'request';
  availability: { weekday: number; start: string; end: string }[];
  durationMinutes: number;
};

/** What the database refuses about a lesson, in the teacher's words. */
const LESSON_CAUSES: [RegExp | string, string][] = [
  [/may take up to/, '수업 정원이 허용 인원을 넘었어요. 정원을 줄여 주세요.'],
  [/subject is not open/, '아직 승인되지 않은 과목이에요. 다른 과목을 골라 주세요.'],
  [/Availability required/, '수업 가능한 요일을 하루 이상 골라 주세요.'],
  [/Availability too short/, '수업 시간이 가능 시간대보다 길어요. 시간대를 넓혀 주세요.'],
  [/Invalid lesson settings/, '수업 시간은 10~240분으로 정해 주세요.'],
  [/Invalid lesson/, '수강료는 0원~1,000만 원 사이로, 무료 체험은 0원으로 입력해 주세요.'],
];

export async function createTeacherLessonWithSession(input: CreateTeacherLessonInput): Promise<{ lessonId: string; sessionId: string | null }> {
  const supabase = createClient();

  const { data, error } = await supabase.rpc('create_teacher_lesson', { p_data: input });
  if (error) throw new Error(explain(error, [
    ...LESSON_CAUSES,
    ['42501', '쌤 심사 승인 후 수업을 개설할 수 있습니다. 심사 상태를 확인해주세요.'],
    ['23P01', '같은 시간에 이미 다른 수업이 있어요. 시간을 바꿔 주세요.'],
  ], '수업을 저장하지 못했습니다. 날짜·가격·정원을 확인해주세요.'));
  return data as { lessonId: string; sessionId: string | null };
}

export type UpdateTeacherLessonInput = {
  title: string;
  level: string | null;
  category: string;
  language?: string;
  supportedLanguages?: string[];
  imageUrl?: string | null;
  videoUrl?: string | null;
  price: number;
  description: string | null;
};

export async function updateTeacherLesson(id: string, input: UpdateTeacherLessonInput): Promise<void> {
  const supabase = createClient();
  const updatePayload: Database['public']['Tables']['teacher_lessons']['Update'] = {
    title: input.title,
    level: input.level,
    category: input.category,
    price: input.price,
    description: input.description,
  };
  if (input.language) updatePayload.language = input.language;
  if (input.supportedLanguages) updatePayload.supported_languages = input.supportedLanguages;
  if (input.imageUrl !== undefined) updatePayload.image_url = input.imageUrl;
  if (input.videoUrl !== undefined) updatePayload.video_url = input.videoUrl;

  const { error } = await supabase
    .from('teacher_lessons')
    .update(updatePayload)
    .eq('id', id);
  if (error) throw new Error(explain(error, LESSON_CAUSES, '수업 정보를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.'));
}

/** What removing a lesson would do: sessions students still hold, empty sessions to come, and whether it was ever booked. */
export type LessonRemovePreview = { title: string; booked: number; empty: number; history: boolean };
export async function previewLessonRemoval(id: string): Promise<LessonRemovePreview> {
  const { data, error } = await createClient().rpc('teacher_lesson_remove_preview', { p_lesson: id });
  if (error || !data) throw new Error(explain(error, [], '수업 정보를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.'));
  const value = data as Record<string, unknown>;
  return { title: String(value.title ?? ''), booked: Number(value.booked) || 0, empty: Number(value.empty) || 0, history: value.history === true };
}
/** Deletes a lesson nobody ever booked; puts away one that has bookings in its past. Says which it did. */
export async function removeTeacherLesson(id: string): Promise<'deleted' | 'archived'> {
  const { data, error } = await createClient().rpc('teacher_remove_lesson', { p_lesson: id });
  if (error) throw new Error(explain(error, [[/Cancel booked sessions first/, '학생이 예약한 일정이 남아 있어요. 그 일정을 먼저 취소해 주세요.']], '수업을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.'));
  return data === 'archived' ? 'archived' : 'deleted';
}
export async function restoreTeacherLesson(id: string): Promise<void> {
  const { error } = await createClient().rpc('teacher_restore_lesson', { p_lesson: id });
  if (error) throw new Error(explain(error, [], '수업을 되살리지 못했어요. 잠시 후 다시 시도해 주세요.'));
}

/** What cancelling one session would do. `recent`: how many booked sessions this teacher cancelled in the last 30 days. */
export type SessionCancelPreview = { title: string; startsAt: string; booked: number; paid: number; hoursBefore: number; open: boolean; recent: number };
export async function previewSessionCancel(id: string): Promise<SessionCancelPreview> {
  const { data, error } = await createClient().rpc('teacher_session_cancel_preview', { p_session: id });
  if (error || !data) throw new Error(explain(error, [], '일정 정보를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.'));
  const value = data as Record<string, unknown>;
  return { title: String(value.title ?? ''), startsAt: String(value.startsAt ?? ''), booked: Number(value.booked) || 0, paid: Number(value.paid) || 0,
    hoursBefore: Number(value.hoursBefore) || 0, open: value.open === true, recent: Number(value.recent) || 0 };
}
/** Cancels one session. Students are told; paid bookings go to the operators for a refund. */
export async function cancelTeacherSession(id: string, reason: string): Promise<{ students: number; refunds: number }> {
  const { data, error } = await createClient().rpc('teacher_cancel_session', { p_session: id, p_reason: reason });
  if (error) throw new Error(explain(error, [
    [/Reason required/, '예약한 학생에게 전할 취소 사유를 10자 이상 적어 주세요.'],
    [/Session already started/, '이미 시작한 수업은 취소할 수 없어요.'],
    [/Session cannot be cancelled/, '이미 끝났거나 취소된 일정이에요.'],
  ], '일정을 취소하지 못했어요. 잠시 후 다시 시도해 주세요.'));
  const value = (data ?? {}) as Record<string, unknown>;
  return { students: Number(value.students) || 0, refunds: Number(value.refunds) || 0 };
}


export type MySessionRow = {
  id: string;
  teacherLessonId: string | null;
  title: string;
  type: 'group' | '1on1' | 'free_trial';
  scheduledAt: string;
  durationMinutes: number;
  capacity: number;
  enrolledCount: number;
  category?: string | null;
  level?: string | null;
  status: string;
  meetingLink: string | null;
};

/** How a teacher's schedule is looked through: a page of sessions, with how many there are in all. */
export type SessionFind = { page?: number; size?: number; type?: string; onlyUpcoming?: boolean;
  /** 'open': still to be taught or being taught now. 'done': completed, cancelled, or its time is over. */ phase?: 'open' | 'done';
  /** Part of a session's name. */ search?: string; /** Only the sessions of this lesson. */ lessonId?: string;
  /** Only sessions within this many days of now: ahead for 'open', back for 'done'. */ days?: number; /** Only sessions somebody has booked. */ booked?: boolean };
export async function findMySessions(teacherId: string, find: SessionFind = {}): Promise<{ rows: MySessionRow[]; total: number }> {
  const { page = 1, size = 20, type = '', onlyUpcoming = false, phase, search = '', lessonId, days, booked } = find;
  const supabase = createClient();
  let query = supabase
    .from('lesson_sessions')
    .select('id, teacher_lesson_id, title, type, scheduled_at, duration_minutes, capacity, enrolled_count, status, meeting_link, teacher_lessons(category, level)', { count: 'exact' })
    .eq('teacher_id', teacherId);

  if (type) query = query.eq('type', type as MySessionRow['type']);
  if (onlyUpcoming) query = query.gte('scheduled_at', new Date().toISOString());
  if (lessonId) query = query.eq('teacher_lesson_id', lessonId);
  if (booked) query = query.gt('enrolled_count', 0);
  const word = search.trim().replace(/[\\%_]/g, '\\$&');
  if (word) query = query.ilike('title', `%${word}%`);
  if (days) query = phase === 'done' ? query.gte('scheduled_at', new Date(Date.now() - days * 86_400_000).toISOString()) : query.lte('scheduled_at', new Date(Date.now() + days * 86_400_000).toISOString());

  // A lesson that was never closed by hand counts as over two hours after its start; the classroom itself shuts half an hour after the end.
  const over = new Date(Date.now() - 2 * 60 * 60_000).toISOString();
  if (phase === 'open') query = query.in('status', ['scheduled', 'ongoing']).gt('scheduled_at', over);
  if (phase === 'done') query = query.or(`status.in.(completed,cancelled),scheduled_at.lte.${over}`);

  // Lessons to come: the nearest first. Lessons that are over: the latest first.
  const { data, error, count } = await query
    .order('scheduled_at', { ascending: phase !== 'done' }).order('id')
    .range((page - 1) * size, page * size - 1);

  if (error) throw new Error(error.message);

  const rows: MySessionRow[] = (data ?? []).map((row: any) => ({
    id: row.id,
    teacherLessonId: row.teacher_lesson_id,
    title: row.title,
    type: row.type,
    scheduledAt: row.scheduled_at,
    durationMinutes: row.duration_minutes,
    capacity: row.capacity,
    enrolledCount: row.enrolled_count,
    category: row.teacher_lessons?.category ?? null,
    level: row.teacher_lessons?.level ?? null,
    status: row.status,
    meetingLink: row.meeting_link,
  }));
  return { rows, total: count ?? 0 };
}
export async function listMySessions(teacherId: string, page = 1, type = '', onlyUpcoming = false, phase?: 'open' | 'done'): Promise<MySessionRow[]> {
  return (await findMySessions(teacherId, { page, type, onlyUpcoming, phase })).rows;
}
