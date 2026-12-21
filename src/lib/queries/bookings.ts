import { explain } from './errors';
import { createClient } from '@/lib/supabase/client';
import type { ClassroomBooking } from '@/lib/campus/classroom';

export type TeacherLesson = {
  id: string;
  teacherId: string;
  type: 'group' | '1on1' | 'free_trial';
  category: string;
  title: string;
  level: string | null;
  price: number;
  currency: string;
  capacity: number;
  description: string | null;
  durationMinutes: number;
  schedulingMode: 'fixed' | 'request';
};

export async function listTeacherLessons(teacherId: string): Promise<TeacherLesson[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('teacher_lessons')
    .select('id, teacher_id, type, category, title, level, price, currency, capacity, description, duration_minutes, scheduling_mode')
    .eq('teacher_id', teacherId)
    .eq('is_published', true)
    .order('price', { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    teacherId: row.teacher_id,
    type: row.type,
    category: row.category,
    title: row.title,
    level: row.level,
    price: row.price,
    currency: row.currency,
    capacity: row.capacity,
    description: row.description,
    durationMinutes: row.duration_minutes,
    schedulingMode: row.scheduling_mode === 'request' ? 'request' : 'fixed',
  }));
}

export type CreateBookingInput = {
  studentId: string;
  teacherId: string;
  teacherLessonId: string;
  title: string;
  type: 'group' | '1on1' | 'free_trial';
  capacity: number;
  scheduledAt: string; // ISO
  durationMinutes: number;
};

export const ALREADY_BOOKED = '이미 신청한 수업이에요. 같은 수업은 한 번만 신청할 수 있어요.';

/** The times of this lesson the signed-in student already holds a booking for (start in ms → the booking). */
export async function listMyBookedStarts(lessonId: string): Promise<Map<number, string>> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getSession();
  const me = auth.session?.user.id, held = new Map<number, string>();
  if (!me) return held;
  const { data, error } = await supabase.from('enrollments').select('id, lesson_sessions!inner(scheduled_at, teacher_lesson_id)')
    .eq('student_id', me).in('status', ['confirmed', 'completed']).eq('lesson_sessions.teacher_lesson_id', lessonId);
  if (error) throw new Error(error.message);
  for (const row of data ?? []) { const session = Array.isArray(row.lesson_sessions) ? row.lesson_sessions[0] : row.lesson_sessions; if (session) held.set(Date.parse(session.scheduled_at), row.id); }
  return held;
}

export async function createBookingDraft(input: CreateBookingInput): Promise<{ enrollmentId: string }> {
  const supabase = createClient();

  const { data, error } = await supabase.rpc('reserve_lesson', { p_lesson: input.teacherLessonId, p_start: input.scheduledAt });
  if (error) throw new Error(explain(error, [
    [/Already booked/, ALREADY_BOOKED],
    [/full/i, '그사이 자리가 모두 찼어요. 다른 시간을 골라 주세요.'],
    [/Free trial already used/, '이 쌤의 무료 체험은 이미 이용했어요. 다른 수업을 골라 주세요.'],
    [/Choose a future lesson/, '이미 시작했거나 지난 시간이에요. 다른 시간을 골라 주세요.'],
    [/Lesson unavailable|not available for sale/, '지금은 신청할 수 없는 수업이에요. 다른 수업을 둘러봐 주세요.'],
    [/Login required/, '로그인한 뒤 다시 신청해 주세요.'],
    [/unavailable/i, '쌤이 수업할 수 없는 시간이에요. 다른 시간을 골라 주세요.'], ['23P01', '쌤이 수업할 수 없는 시간이에요. 다른 시간을 골라 주세요.'],
  ], '신청하지 못했어요. 잠시 후 다시 시도해 주세요.'));
  return data as { enrollmentId: string };
}

export type EnrollmentDetail = ClassroomBooking & {
  /** The teacher cancelled the session and a paid booking still waits for its refund. */
  refundPending: boolean;
  id: string;
  sessionId: string;
  durationMinutes: number;
  sessionTitle: string;
  teacherId: string;
  teacherName: string;
  teacherHeadline: string | null;
  teacherLessonId: string | null;
  price: number;
  currency: string;
};

export async function getEnrollmentDetail(enrollmentId: string): Promise<EnrollmentDetail | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('enrollments')
    .select(
      'id, status, session_id, reserved_price, reserved_currency, expires_at, lesson_sessions(status, scheduled_at, duration_minutes, title, teacher_id, teacher_lesson_id, teacher_lessons(price, currency), profiles!lesson_sessions_teacher_id_fkey(name))',
    )
    .eq('id', enrollmentId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  const session = Array.isArray(data.lesson_sessions) ? data.lesson_sessions[0] : data.lesson_sessions;
  if (!session) return null;

  const lesson = Array.isArray(session.teacher_lessons) ? session.teacher_lessons[0] : session.teacher_lessons;
  const teacherProfile = Array.isArray(session.profiles) ? session.profiles[0] : session.profiles;

  let teacherHeadline: string | null = null;
  try {
    const { data: teacherProfileRow } = await supabase
      .from('teacher_profiles')
      .select('headline')
      .eq('profile_id', session.teacher_id)
      .maybeSingle();
    teacherHeadline = teacherProfileRow?.headline ?? null;
  } catch {
    teacherHeadline = null;
  }

  return {
    id: data.id,
    // A session the teacher cancelled is a cancelled booking to the student, also while a paid one still waits for its refund.
    status: session.status === 'cancelled' ? 'cancelled' as const : data.status,
    refundPending: session.status === 'cancelled' && data.status === 'confirmed',
    expiresAt: data.expires_at,
    sessionStatus: session.status,
    sessionId: data.session_id,
    scheduledAt: session.scheduled_at,
    durationMinutes: session.duration_minutes,
    sessionTitle: session.title,
    teacherId: session.teacher_id,
    teacherName: teacherProfile?.name ?? '쌤',
    teacherHeadline,
    teacherLessonId: session.teacher_lesson_id,
    price: data.reserved_price ?? lesson?.price ?? 0,
    currency: data.reserved_currency ?? lesson?.currency ?? 'KRW',
  };
}

export async function hasUsedFreeTrial(studentId: string, teacherId: string): Promise<boolean> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('enrollments')
    .select('id, status, expires_at, lesson_sessions!inner(type, teacher_id)')
    .eq('student_id', studentId)
    .eq('lesson_sessions.teacher_id', teacherId)
    .eq('lesson_sessions.type', 'free_trial')
    .neq('status', 'cancelled');

  if (error) throw new Error(error.message);
  // An unfinished reservation is not a used trial: choosing another time replaces it (reserve_lesson).
  return (data ?? []).some((row) => row.status !== 'pending_payment');
}

export type ConfirmPaymentInput = {
  enrollmentId: string;
  studentId: string;
  amount: number;
  method: 'card' | 'paypal' | 'kakaopay';
  userCouponId?: string;
};

export async function confirmPayment(input: ConfirmPaymentInput): Promise<void> {
  const supabase = createClient();

  const { error } = await supabase.rpc('checkout_free_booking', { p_enrollment: input.enrollmentId, p_coupon: input.userCouponId || null });
  if (error) throw new Error(explain(error, [
    ['P0003', '유료 결제는 준비 중입니다. 결제가 진행되지 않았습니다.'],
    [/Reservation expired/, '예약 대기 시간(15분)이 지났어요. 수업 시간을 다시 골라 주세요.'],
    [/Coupon unavailable/, '선택한 쿠폰을 쓸 수 없어요. 쿠폰 없이 진행하거나 다른 쿠폰을 골라 주세요.'],
    [/full/i, '그사이 자리가 모두 찼어요. 다른 시간을 골라 주세요.'],
    [/Login required/, '로그인한 뒤 다시 시도해 주세요.'],
  ], '예약을 확정하지 못했어요. 내 수업에서 예약 상태를 확인해 주세요.'));
}

export type MyEnrollment = ClassroomBooking & {
  id: string;
  sessionId: string;
  sessionTitle: string;
  teacherName: string;
};

export type PaymentHistoryItem = {
  mode: 'test' | 'live';
  verified: boolean;
  id: string;
  createdAt: string;
  status: 'pending' | 'succeeded' | 'refunded' | 'cancelled';
  method: 'card' | 'paypal' | 'kakaopay';
  amount: number;
  currency: string;
  title: string;
};

export async function listPaymentHistory(studentId: string, page = 1, filter = '전체'): Promise<PaymentHistoryItem[]> {
  const supabase = createClient();
  const read = (columns: string) => supabase
    .from('payments')
    .select(columns)
    .in('status', filter === '결제 완료' ? ['succeeded'] : filter === '결제 취소' ? ['cancelled', 'refunded'] : ['pending', 'succeeded', 'refunded', 'cancelled'])
    .eq('student_id', studentId)
    .order('created_at', { ascending: false }).order('id', { ascending: false }).range((page - 1) * 20, page * 20 - 1);
  type Row = { id: string; created_at: string; status: PaymentHistoryItem['status']; method: PaymentHistoryItem['method']; amount: number; currency: string; verified_payment: boolean; payment_environment?: string; enrollments: unknown };
  const columns = 'id, created_at, status, method, amount, currency, verified_payment, enrollments(lesson_sessions(title))';
  let result = await read(columns.replace('verified_payment,', 'verified_payment, payment_environment,'));
  // Databases from before test payments have no payment_environment column; every payment there is live.
  if (result.error?.code === '42703') result = await read(columns);
  if (result.error) throw new Error(result.error.message);
  const data = result.data as unknown as Row[] | null;

  return (data ?? []).map((row) => {
    const enrollment = (Array.isArray(row.enrollments) ? row.enrollments[0] : row.enrollments) as { lesson_sessions?: { title: string } | { title: string }[] | null } | null;
    const session = enrollment?.lesson_sessions ? (Array.isArray(enrollment.lesson_sessions) ? enrollment.lesson_sessions[0] : enrollment.lesson_sessions) : null;
    return {
      id: row.id,
      createdAt: row.created_at,
      status: row.status,
      method: row.method,
      verified: row.verified_payment,
      mode: row.payment_environment === 'test' ? 'test' : 'live',
      amount: row.amount,
      currency: row.currency,
      title: session?.title ?? '수업 결제',
    };
  });
}

export async function listMyEnrollments(studentId: string, page = 1): Promise<MyEnrollment[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('enrollments')
    .select('id, status, session_id, expires_at, lesson_sessions(status, scheduled_at, title, profiles!lesson_sessions_teacher_id_fkey(name))')
    .eq('student_id', studentId)
    .order('created_at', { ascending: false }).order('id', { ascending: false }).range((page - 1) * 20, page * 20 - 1);

  if (error) throw new Error(error.message);

  return (data ?? [])
    .map((row) => {
      const session = Array.isArray(row.lesson_sessions) ? row.lesson_sessions[0] : row.lesson_sessions;
      if (!session) return null;
      const teacherProfile = Array.isArray(session.profiles) ? session.profiles[0] : session.profiles;
      return {
        id: row.id,
        status: session.status === 'cancelled' ? 'cancelled' : String(row.status),
        expiresAt: row.expires_at,
        sessionStatus: session.status,
        sessionId: row.session_id,
        scheduledAt: session.scheduled_at,
        sessionTitle: session.title,
        teacherName: teacherProfile?.name ?? '쌤',
      };
    })
    .filter((row): row is MyEnrollment => row !== null);
}
