'use client';
import { Price } from '@/lib/money';
import { useUiLanguage } from '@/lib/i18n/language';
import { weekdayLabel } from '@/lib/i18n/teacher-format';
import { translateUi } from '@/lib/i18n/messages';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useAlertState } from '@/components/shared/AlertDialog';
import Link from 'next/link';
import { ClipboardCheck, DoorOpen, FolderOpen } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getTeacherLesson, type TeacherLessonRow } from '@/lib/queries/teacherLessons';
import { createClient } from '@/lib/supabase/client';
import { useAuthStore } from '@/stores/auth-store';
import { useParams } from 'next/navigation';

type Session = { id: string; scheduled_at: string; duration_minutes: number; enrolled_count: number; capacity: number; status: string };

export default function LessonDetailPage() {
  const { lang, t } = useUiLanguage();
  const params = useParams<{ id: string }>();
  const user = useAuthStore(s => s.user);
  const [lesson, setLesson] = useState<TeacherLessonRow | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [error, setError] = useAlertState<string>('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!user) return;
    const refresh = () => setRevision(value => value + 1);
    const supabase = createClient();
    const channel = supabase.channel(`lesson-detail-${params.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lesson_sessions', filter: `teacher_lesson_id=eq.${params.id}` }, refresh).subscribe();
    window.addEventListener('focus', refresh);
    return () => { window.removeEventListener('focus', refresh); void supabase.removeChannel(channel); };
  }, [params.id, user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.all([
      getTeacherLesson(params.id),
      createClient().from('lesson_sessions').select('id, scheduled_at, duration_minutes, enrolled_count, capacity, status').eq('teacher_lesson_id', params.id).eq('teacher_id', user.id).order('scheduled_at'),
    ])
      .then(([row, result]) => {
        if (!active) return;
        if (!row || row.teacherId !== user.id) throw new Error('수업을 찾을 수 없습니다.');
        if (result.error) throw result.error;
        setError(''); setLesson(row); setSessions(result.data ?? []);
      }).catch(() => { if (active) setError('수업을 불러오지 못했습니다. 수업관리에서 다시 시도해주세요.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [params.id, user, revision, setError]);

  return <UiCopy><main className="mx-auto max-w-3xl space-y-6 px-container-margin py-8 pb-32 font-body-md">
    <Link href="/teacher/lessons" className="text-primary font-semibold">← 수업관리</Link>
    {loading ? <p>불러오는 중...</p> : error ? <p role="alert">{error}</p> : lesson && <>
      {lesson.imageUrl && (
        <div className="overflow-hidden rounded-xl border border-outline-variant/30 bg-surface-container-lowest shadow-xs">
          <div className="relative aspect-video w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={lesson.imageUrl} alt={lesson.title} className="h-full w-full object-cover" />
          </div>
        </div>
      )}
      <h1 translate="no" className="font-headline-lg text-headline-lg text-on-surface">{lesson.title}</h1>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">🗣 진행 언어: {lesson.language || '한국어'}</span>
        {lesson.supportedLanguages && lesson.supportedLanguages.length > 0 && (
          <span className="rounded bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 border border-teal-200">
            💬 대응 언어: {lesson.supportedLanguages.map(label => translateUi(label, lang)).join(', ')}
          </span>
        )}
        <span className="rounded bg-secondary/10 px-2.5 py-1 text-xs font-semibold text-secondary">{lesson.category}</span>
        <span className="rounded bg-tertiary/10 px-2.5 py-1 text-xs font-semibold text-tertiary">🎯 대상: {lesson.level || '누구나'}</span>
        <span className="rounded bg-slate-100 px-2.5 py-1 text-xs text-on-surface">{lesson.schedulingMode === 'fixed' ? '시간 확정형' : '학생 신청형'}</span>
        <span className="rounded bg-slate-100 px-2.5 py-1 text-xs text-on-surface">{lesson.isPublished ? '공개 중' : '비공개'}</span>
        {lesson.videoUrl && (
          <a
            href={lesson.videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600 border border-red-200 hover:bg-red-100"
          >
            <span className="material-symbols-outlined text-[13px]">smart_display</span>
            소개 영상 보기
          </a>
        )}
      </div>
      <p className="font-semibold text-on-surface"><Price krw={lesson.price} free={t('Free', '무료')} charged /> · {t(`Capacity: ${lesson.capacity}`, `정원 ${lesson.capacity}명`)}</p>
      <p className="whitespace-pre-wrap text-on-surface-variant">{lesson.description ? <span translate="no">{lesson.description}</span> : '등록된 설명이 없습니다.'}</p>
      {lesson.schedulingMode === 'request' && <section className="rounded-xl border p-5">
        <h2 className="font-bold">매주 신청 가능한 시간 (한국 시간)</h2>
        {lesson.availability.map((window, i) => <p key={i}>{weekdayLabel(window.weekday, lang, 'long')} {window.start}–{window.end}</p>)}
        <p className="mt-2 text-primary font-semibold">{t(`${lesson.durationMinutes} min per class · A session is scheduled when a student chooses a time.`, `회당 ${lesson.durationMinutes}분 수업 · 학생이 시간을 선택하면 수업 일정이 생성됩니다.`)}</p>
      </section>}
      <div className="flex gap-4"><Link className="text-primary font-bold hover:underline" href={`/teacher/lessons/edit?id=${lesson.id}`}>수업 정보 수정</Link><Link className="text-primary hover:underline" href={`/teachers/${lesson.teacherId}`}>학생에게 보이는 수업 확인</Link></div>
      <section className="space-y-3"><h2 className="text-xl font-bold">수업 일정</h2>
        {!sessions.length && <p className="text-on-surface-variant">아직 개설된 일정이 없습니다. 학생 신청을 기다리고 있습니다.</p>}
        {sessions.map(session => <article key={session.id} className="rounded-xl border p-4 bg-surface-container-lowest shadow-xs">
          <p className="font-semibold text-slate-900">{new Date(session.scheduled_at).toLocaleString(lang, { timeZone: 'Asia/Seoul' })} {t(`(Korea time) · ${session.duration_minutes} min`, `(한국 시간) · ${session.duration_minutes}분 수업`)}</p>
          <p className="text-sm text-on-surface-variant">{t(`${session.enrolled_count}/${session.capacity} seats booked`, `${session.enrolled_count}/${session.capacity}명 예약`)} · {session.status === 'scheduled' ? '예정' : session.status}</p>
          {/* What the teacher does with this session: into the classroom first, then the two things to look up. */}
          <div className="mt-4 flex flex-col gap-2 border-t border-outline-variant/30 pt-4 sm:flex-row sm:flex-wrap sm:items-center" data-session-actions="">
            {(session.status === 'scheduled' || session.status === 'ongoing') && <Link href={`/teacher/classroom/${session.id}`} data-lesson-enter-classroom="" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-[15px] font-bold text-on-primary hover:brightness-110 sm:order-last sm:ml-auto"><DoorOpen size={18} aria-hidden />{t('Enter classroom', '교실 입장')}</Link>}
            <Link className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-outline-variant bg-white px-4 text-sm font-semibold text-on-surface hover:border-primary hover:text-primary" href={`/teacher/lessons/attendance?session=${session.id}`}><ClipboardCheck size={17} aria-hidden />{t('Students and attendance', '예약 학생·출석 확인')}</Link>
            <Link href={`/sessions/${session.id}`} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-outline-variant bg-white px-4 text-sm font-semibold text-on-surface hover:border-primary hover:text-primary"><FolderOpen size={17} aria-hidden />{t('Materials', '수업 자료')}</Link>
          </div>
        </article>)}
      </section>
    </>}
  </main></UiCopy>;
}
