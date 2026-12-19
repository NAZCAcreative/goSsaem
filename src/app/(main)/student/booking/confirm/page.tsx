'use client';
import { Price } from '@/lib/money';
import { useUiLanguage } from '@/lib/i18n/language';
import { UiCopy } from '@/lib/i18n/UiCopy';

import Link from 'next/link';
import { useAlertState, showError, showWarning } from '@/components/shared/AlertDialog';

import { PageLoading } from '@/components/shared/PageLoading';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { getTeacherDetail, type TeacherDetail } from '@/lib/queries/teachers';
import { ALREADY_BOOKED, createBookingDraft, hasUsedFreeTrial, listMyBookedStarts, listTeacherLessons, type TeacherLesson } from '@/lib/queries/bookings';
import { createClient } from '@/lib/supabase/client';
import { useAuthStore } from '@/stores/auth-store';
import { useTimeZone } from '@/lib/use-time-zone';
import { formatLessonTime } from '@/lib/time';

const WEEK_DAYS = ['일', '월', '화', '수', '목', '금', '토'];
type BookingSlot = { start: string; duration: number; label: string; period: '오전' | '오후' | '저녁' };
const PERIODS: ('오전' | '오후' | '저녁')[] = ['오전', '오후', '저녁'];

function buildMonthGrid(year: number, month: number) {
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = Array.from({ length: firstWeekday }, () => null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(day);
  return cells;
}

function BookingConfirmContent() {
  const { lang } = useUiLanguage();
  const zone = useTimeZone(true);
  const router = useRouter();
  const searchParams = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const teacherId = searchParams.get('teacher');
  const requestedLesson = searchParams.get('lesson');
  const rawStart = searchParams.get('start');
  const requestedStart = rawStart && Number.isFinite(Date.parse(rawStart)) ? new Date(rawStart).toISOString() : null;

  const [teacher, setTeacher] = useState<TeacherDetail | null>(null);
  const [lessons, setLessons] = useState<TeacherLesson[]>([]);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [freeTrialUsed, setFreeTrialUsed] = useState(false);

  const today = useMemo(() => new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Seoul' })), []);
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState(today.getDate());
  const [selectedSlot, setSelectedSlot] = useState<BookingSlot | null>(null);
  const [slots, setSlots] = useState<BookingSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotError, setSlotError] = useAlertState<string>('');

  const viewedMonth = useMemo(() => new Date(today.getFullYear(), today.getMonth() + monthOffset, 1), [today, monthOffset]);
  const monthLabel = viewedMonth.toLocaleDateString(lang, { month: 'long', year: 'numeric' });
  const calendarCells = useMemo(() => buildMonthGrid(viewedMonth.getFullYear(), viewedMonth.getMonth()), [viewedMonth]);

  useEffect(() => {
    setTeacher(null); setLessons([]); setSelectedLessonId(null); setSelectedSlot(null);
    if (!teacherId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    let cancelled = false;

    async function load() {
      try {
        const [detail, teacherLessons, usedTrial] = await Promise.all([
          getTeacherDetail(teacherId!),
          listTeacherLessons(teacherId!),
          user ? hasUsedFreeTrial(user.id, teacherId!) : Promise.resolve(false),
        ]);
        if (cancelled) return;
        setTeacher(detail);
        setLessons(teacherLessons);
        setFreeTrialUsed(usedTrial);
        const requested = searchParams.get('lesson');
        const availableLessons = teacherLessons.filter(lesson => !(lesson.type === 'free_trial' && usedTrial));
        const firstAvailable = requested ? availableLessons.find(lesson => lesson.id === requested) : availableLessons[0];
        setSelectedLessonId(firstAvailable?.id ?? null);
      } catch {
        if (!cancelled) showError('쌤 정보를 불러오지 못했습니다');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teacherId, user, requestedLesson]);

  const selectedLesson = lessons.find((lesson) => lesson.id === selectedLessonId) ?? null;

  useEffect(() => {
    if (!selectedLessonId || !user) return;
    if (requestedStart && selectedLessonId === requestedLesson) {
      const date = new Date(new Date(requestedStart).toLocaleString('en-US', { timeZone: 'Asia/Seoul' }));
      setMonthOffset((date.getFullYear() - today.getFullYear()) * 12 + date.getMonth() - today.getMonth());
      setSelectedDay(date.getDate());
      return;
    }
    if (selectedLesson?.schedulingMode !== 'fixed') return;
    let active = true;
    void createClient().from('lesson_sessions').select('scheduled_at')
      .eq('teacher_lesson_id', selectedLessonId).eq('status', 'scheduled')
      .gt('scheduled_at', new Date().toISOString()).order('scheduled_at').limit(1)
      .then(({ data }) => {
        if (!active || !data?.[0]) return;
        const date = new Date(new Date(data[0].scheduled_at).toLocaleString('en-US', { timeZone: 'Asia/Seoul' }));
        setMonthOffset((date.getFullYear() - today.getFullYear()) * 12 + date.getMonth() - today.getMonth());
        setSelectedDay(date.getDate());
      });
    return () => { active = false; };
  }, [selectedLessonId, selectedLesson?.schedulingMode, user, today, requestedStart, requestedLesson]);

  useEffect(() => {
    let cancelled = false;
    setSelectedSlot(null); setSlots([]); setSlotError(''); setSlotsLoading(false);
    if (!selectedLessonId || !user) return;
    const day = Math.min(selectedDay, new Date(viewedMonth.getFullYear(), viewedMonth.getMonth() + 1, 0).getDate());
    if (day !== selectedDay) { setSelectedDay(day); return; }
    const date = viewedMonth.getFullYear() + '-' + String(viewedMonth.getMonth() + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
    setSlotsLoading(true);
    createClient().rpc('lesson_booking_slots', { p_lesson: selectedLessonId, p_day: date }).then(({ data, error }) => {
      if (cancelled) return;
      if (error) setSlotError('예약 가능 시간을 불러오지 못했습니다. 날짜를 다시 선택해주세요.');
      else {
        const available = (data as { start: string; duration: number }[]).map(slot => {
          const hour = Number(new Date(slot.start).toLocaleString('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', hourCycle: 'h23' }));
          return { ...slot, label: new Date(slot.start).toLocaleTimeString(lang, { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false }), period: (hour < 12 ? '오전' : hour < 18 ? '오후' : '저녁') as BookingSlot['period'] };
        });
        const requestedDay = requestedStart ? new Date(new Date(requestedStart).getTime()+9*3600000).toISOString().slice(0,10) : null;
        const needsExact = selectedLessonId === requestedLesson && date === requestedDay;
        const chosen = needsExact ? available.find(slot => new Date(slot.start).toISOString() === requestedStart) : available[0];
        setSlots(available); setSelectedSlot(chosen || null);
        if (needsExact && !chosen) setSlotError('선택한 일정이 마감되었거나 변경되었습니다. 다른 예약 가능 시간을 선택해주세요.');
      }
      setSlotsLoading(false);
    });
    return () => { cancelled = true; };
  }, [selectedLessonId, selectedDay, viewedMonth, user, setSlotError, requestedStart, requestedLesson, lang]);

  // Holding a seat for a paid class that cannot be paid for yet would only block it for others.
  const [paidOpen, setPaidOpen] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    void fetch('/api/payments/config', { cache: 'no-store' }).then(response => response.json())
      .then(result => { if (active) setPaidOpen(result.enabled === true || result.mockAvailable === true); })
      .catch(() => { if (active) setPaidOpen(true); });
    return () => { active = false; };
  }, []);
  // A time of this lesson the student already holds: said before the press, not after it.
  const [held, setHeld] = useState<Map<number, string>>(new Map());
  useEffect(() => { let cancelled = false; setHeld(new Map()); if (selectedLessonId && user) listMyBookedStarts(selectedLessonId).then(value => { if (!cancelled) setHeld(value); }).catch(() => {}); return () => { cancelled = true; }; }, [selectedLessonId, user]);
  const heldBooking = selectedSlot ? held.get(Date.parse(selectedSlot.start)) : undefined;
  const paidClosed = !!selectedLesson && selectedLesson.price > 0 && paidOpen === false;

  const handleSubmit = async () => {
    if (paidClosed) return;
    if (heldBooking) { showWarning(ALREADY_BOOKED); return; }
    if (!user) {
      showWarning('로그인 후 예약할 수 있습니다');
      router.push('/signup');
      return;
    }
    if (!teacherId || !teacher || !selectedLesson || !selectedSlot || slotsLoading || submitting) {
      showWarning('예약할 수업을 선택해주세요');
      return;
    }

    const scheduledAt = new Date(selectedSlot.start);

    setSubmitting(true);
    try {
      const { enrollmentId } = await createBookingDraft({
        studentId: user.id,
        teacherId,
        teacherLessonId: selectedLesson.id,
        title: selectedLesson.title,
        type: selectedLesson.type,
        capacity: selectedLesson.capacity,
        scheduledAt: scheduledAt.toISOString(),
        durationMinutes: selectedSlot.duration,
      });
      router.push(`/student/payment?enrollment=${enrollmentId}`);
    } catch (err) {
      showError(err instanceof Error ? err.message : '예약에 실패했습니다');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <PageLoading />;

  if (!teacherId || !teacher) {
    return (
      <UiCopy><div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-container-margin text-center">
        <p className="font-headline-md text-headline-md text-on-surface">예약할 쌤을 찾을 수 없습니다</p>
        <a href="/student/search" className="rounded-lg bg-primary px-6 py-3 font-label-lg text-on-primary">
          쌤 검색으로 돌아가기
        </a>
      </div></UiCopy>
    );
  }

  return (
    <UiCopy><div className="flex min-h-screen flex-col bg-background font-body-md text-on-surface">
      <div className="flex h-16 w-full items-center px-container-margin">
        <button
          type="button"
          onClick={() => router.back()}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-on-surface transition-colors hover:bg-surface-container-high active:scale-[0.98]"
          aria-label="뒤로가기"
        >
          <span className="material-symbols-outlined">arrow_back</span>
        </button>
      </div>
      <main className="booking-desktop-grid mx-auto w-full max-w-6xl flex-grow overflow-y-auto pb-64 lg:pb-8">
        <section className="px-container-margin py-stack-lg">
          <div className="mb-stack-md flex items-center gap-4">
            <div translate="no" className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-primary-fixed bg-primary/10 font-headline-md text-headline-md text-primary shadow-sm">
              {teacher.name.slice(0, 1)}
            </div>
            <div>
              <h1 translate={selectedLesson?.title ? 'no' : undefined} className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface">{selectedLesson?.title || '예약할 수업을 선택해주세요'}</h1>
              <p className="mt-2 text-body-md text-on-surface-variant">{teacher.name} 쌤 · 수업 예약</p>
            </div>
          </div>
          <div className="flex h-1 overflow-hidden rounded-full bg-surface-container">
            <div className="h-full w-2/3 bg-primary" />
          </div>
          <div className="mt-2 flex justify-between">
            <span className="font-label-sm text-label-sm text-primary">시간 선택</span>
            <span className="font-label-sm text-label-sm text-outline">2단계 중 1단계</span>
          </div>
        </section>

        {requestedLesson && !lessons.some(lesson => lesson.id === requestedLesson) && <p role="alert" className="mx-container-margin mb-5 rounded-xl bg-primary/5 p-4 text-sm">선택한 수업은 현재 예약할 수 없습니다. 다른 수업을 선택해주세요.</p>}
        {lessons.length > 0 && (
          <section className="booking-lesson-choice mb-section-gap px-container-margin">
            <h3 className="mb-stack-md font-headline-md text-headline-md">수업 선택</h3>
            <div className="flex flex-wrap gap-2">
              {lessons.map((lesson) => {
                const active = selectedLessonId === lesson.id;
                const disabled = lesson.type === 'free_trial' && freeTrialUsed;
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedLessonId(lesson.id)}
                    className={`rounded-xl border px-4 py-3 text-left transition-colors ${
                      disabled
                        ? 'cursor-not-allowed border-outline-variant/30 bg-surface-container-low opacity-50'
                        : active
                        ? 'border-primary bg-primary-fixed'
                        : 'border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <p translate="no" className="font-label-lg text-label-lg text-on-surface">{lesson.title}</p>
                      {lesson.type === 'free_trial' && (
                        <span className="rounded bg-secondary/10 px-1.5 py-0.5 text-xs font-bold text-secondary">무료체험</span>
                      )}
                    </div>
                    <p className="font-label-sm text-label-sm text-on-surface-variant">
                      {lesson.category} · {lesson.schedulingMode === 'request' ? '학생 신청형' : '시간 확정형'} ·
                      <Price krw={lesson.price} free="무료" /> · {lesson.type === '1on1' ? '1:1' : lesson.type === 'free_trial' ? '무료체험' : '그룹'}
                      {disabled && ' · 이미 사용함'}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section className="mb-section-gap px-container-margin">
          <div className="rounded-xl bg-surface-container-lowest p-stack-md shadow-[0px_4px_20px_rgba(0,0,0,0.04)]">
            <div className="mb-stack-lg flex items-center justify-between">
              <button
                type="button"
                onClick={() => setMonthOffset((prev) => Math.max(0, prev - 1))}
                disabled={monthOffset === 0}
                className="material-symbols-outlined rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-30"
                aria-label="이전 달"
              >
                chevron_left
              </button>
              <h2 className="font-headline-md text-headline-md">{monthLabel}</h2>
              <button
                type="button"
                onClick={() => setMonthOffset((prev) => Math.min(6, prev + 1))}
                disabled={monthOffset >= 6}
                className="material-symbols-outlined rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-30"
                aria-label="다음 달"
              >
                chevron_right
              </button>
            </div>
            <div className="mb-2 grid grid-cols-7 gap-1 text-center">
              {WEEK_DAYS.map((day) => (
                <span key={day} className={`font-label-sm text-label-sm uppercase ${day === '일' ? 'text-error' : 'text-outline'}`}>
                  {day}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-x-1 gap-y-2">
              {calendarCells.map((day, index) => {
                if (day === null) return <div key={`blank-${index}`} />;
                const selected = selectedDay === day;
                const isPast = monthOffset === 0 && day < today.getDate();
                return (
                  <button
                    type="button"
                    key={day}
                    disabled={isPast}
                    onClick={() => setSelectedDay(day)}
                    className={`flex h-10 w-10 items-center justify-center rounded-lg font-body-md ${
                      selected
                        ? 'scale-105 bg-primary font-bold text-white shadow-md'
                        : isPast
                        ? 'cursor-not-allowed text-outline-variant'
                        : 'hover:bg-surface-container-low'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="px-container-margin">
          <div className="mb-stack-md flex items-center justify-between">
            <h3 className="font-headline-md text-headline-md">예약 가능한 시간</h3>
            <span className="flex items-center gap-1 font-label-sm text-label-sm text-on-surface-variant">
              <span className="material-symbols-outlined text-[16px]">schedule</span>
              {selectedSlot ? selectedSlot.duration + '분 수업' : '시간 선택'}
            </span>
          </div>
          {slotsLoading && <p role="status">예약 가능 시간을 확인하는 중...</p>}
          {slotError && <p role="alert" className="text-red-600">{slotError}</p>}
          {!slotsLoading && !slotError && !slots.length && <p className="rounded-xl bg-slate-50 p-4 text-sm">선택한 날짜에 예약 가능한 시간이 없습니다.</p>}
          <div className="space-y-4">
            {PERIODS.map((period) => {
              const slotsInPeriod = slots.filter((slot) => slot.period === period);
              if (slotsInPeriod.length === 0) return null;
              return (
                <div key={period}>
                  <p className="mb-2 font-label-sm text-label-sm font-semibold text-on-surface-variant">{period}</p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {slotsInPeriod.map((slot) => {
                      const selected = selectedSlot?.start === slot.start;
                      return (
                        <button
                          type="button"
                          key={`${slot.period}-${slot.label}`}
                          onClick={() => { setSelectedSlot(slot); setSlotError(''); }}
                          className={`rounded-xl border px-4 py-3 font-label-lg transition-all duration-200 ${
                            selected
                              ? 'border-primary bg-primary text-white shadow-sm'
                              : 'border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary hover:bg-primary-fixed'
                          }`}
                        >
                          {slot.label}
                          {zone !== 'Asia/Seoul' && <small className="mt-1 block text-xs">{formatLessonTime(slot.start,zone)}</small>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-stack-lg flex items-start gap-3 rounded-xl bg-primary-fixed p-stack-md">
            <span className="material-symbols-outlined text-primary">info</span>
            <p className="text-body-md text-on-surface">
              수업 시간은 한국 시간 기준으로 표시됩니다: <strong>GMT+9 (서울)</strong>.
              {selectedSlot && <span className="mt-2 block">내 시간대: {formatLessonTime(selectedSlot.start,zone)}</span>}
            </p>
          </div>
        </section>
      </main>

      <div className="desktop-inline-action fixed bottom-20 left-0 z-50 w-full bg-gradient-to-t from-background via-background to-transparent px-container-margin pb-3 pt-4">
        <div className="mx-auto flex max-w-xl flex-col gap-2">
          {paidClosed && <p role="status" className="rounded-lg bg-surface-container-low px-4 py-3 text-center text-sm text-on-surface">유료 수업 결제는 준비 중입니다. 지금은 무료 수업만 예약할 수 있습니다.</p>}
          {heldBooking && <p role="alert" data-booking-held="" className="rounded-lg bg-primary/10 px-4 py-3 text-center text-sm font-semibold text-primary"><span>{ALREADY_BOOKED}</span> <Link href={'/student/bookings/' + heldBooking} className="underline">내 예약 보기</Link></p>}
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting || !selectedLesson || !selectedSlot || slotsLoading || paidClosed || !!heldBooking}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-lg primary-gradient-btn font-headline-md text-white shadow-sm transition-all active:scale-[0.98] disabled:opacity-60"
          >
            {submitting ? '예약 처리 중...' : heldBooking ? '이미 신청한 수업' : paidClosed ? '유료 결제 준비 중' : selectedLesson && selectedLesson.price === 0 ? '예약 확인 단계로 계속하기' : '결제 단계로 계속하기'}
            <span className="material-symbols-outlined">arrow_forward</span>
          </button>
        </div>
      </div>
    </div></UiCopy>
  );
}

export default function BookingConfirmPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <BookingConfirmContent />
    </Suspense>
  );
}
