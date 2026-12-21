'use client';
import { Price } from '@/lib/money';
import { useUiLanguage } from '@/lib/i18n/language';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { showError } from '@/components/shared/AlertDialog';

import { PageContent } from '@/components/shared/PageContent';
import Link from 'next/link';
import { Plus, Search } from 'lucide-react';
import { ListPager } from '@/components/shared/ListPager';
import { useEffect, useState, useRef } from 'react';
import { showToast } from '@/components/shared/Toast';
import { findMySessions, findMyLessons, restoreTeacherLesson, type TeacherLessonRow, type MySessionRow } from '@/lib/queries/teacherLessons';
import { useAuthStore } from '@/stores/auth-store';
import { createClient } from '@/lib/supabase/client';
import { CopyLessonButton } from '@/components/features/teacher/CopyLessonButton';
import { CancelSessionDialog, RemoveLessonDialog } from '@/components/features/teacher/LessonRemoval';

const BADGE_BY_TYPE: Record<MySessionRow['type'], string> = { '1on1': '1:1', group: '그룹', free_trial: '무료' };
const TYPE_LABEL_FALLBACK: Record<MySessionRow['type'], string> = { '1on1': '1:1 화상 수업', group: '그룹 수업', free_trial: '무료 체험' };
const ACCENT_BY_TYPE: Record<MySessionRow['type'], string> = { '1on1': 'bg-primary', group: 'bg-secondary-container', free_trial: 'bg-outline-variant' };
const BADGE_ICON_BY_TYPE: Record<MySessionRow['type'], string> = { '1on1': 'person', group: 'groups', free_trial: 'volunteer_activism' };
const LESSONS_PER_PAGE = 10;
const BADGE_CLASS = 'bg-primary-fixed text-on-primary-fixed-variant';


function isToday(iso: string) {
  const day = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' });
  return day(new Date(iso)) === day(new Date());
}

function formatDateTime(iso: string, locale: string) {
  const date = new Date(iso);
  return {
    date: date.toLocaleDateString(locale, { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short' }),
    time: date.toLocaleTimeString(locale, { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false }) + ' KST',
  };
}

export default function TeacherLessonsPage() {
  const { lang } = useUiLanguage();
  const [page, setPage] = useState(1);
  // The schedule is shown in two lists: lessons still to teach or running now, and lessons that are over.
  const [phase, setPhase] = useState<'open' | 'done'>('open');
  const [lessonPage, setLessonPage] = useState(1);
  // The registered lessons are searched by name: what is typed, and the word last asked for.
  const [typed, setTyped] = useState(''), [word, setWord] = useState(''), [lessonsLoading, setLessonsLoading] = useState(true);
  const lessonVersion = useRef(0);
  const user = useAuthStore((s) => s.user);
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const [lessons, setLessons] = useState<TeacherLessonRow[]>([]);
  const [sessions, setSessions] = useState<MySessionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const requestVersion = useRef(0);
  const [loadError, setLoadError] = useState(false);
  // The one decision open now: a session being cancelled or a lesson being removed. `away`: the list shows the lessons put away.
  const [asking, setAsking] = useState<{ sessions: string[] } | { lessons: string[] } | null>(null), [away, setAway] = useState(false);
  // A teacher may come to have thousands of sessions and lessons: each list is narrowed (name, period, state), counted, and read a page at a time.
  const [sessionTyped, setSessionTyped] = useState(''), [sessionWord, setSessionWord] = useState(''), [days, setDays] = useState(0), [bookedOnly, setBookedOnly] = useState(false);
  const [ofLesson, setOfLesson] = useState<{ id: string; title: string } | null>(null);
  const [sessionTotal, setSessionTotal] = useState(0), [lessonTotal, setLessonTotal] = useState(0);
  const [lessonState, setLessonState] = useState<'' | 'on' | 'off'>(''), [lessonSort, setLessonSort] = useState<'new' | 'name'>('new');
  // What is ticked on the page in view, to cancel or remove together. Moving to another page or filter clears it.
  const [pickedSessions, setPickedSessions] = useState<string[]>([]), [pickedLessons, setPickedLessons] = useState<string[]>([]);
  const schedule = useRef<HTMLElement>(null);

  const load = async () => {
    if (!user) return false;
    const version = ++requestVersion.current;
    setLoadError(false);
    try {
      const data = await findMySessions(user.id, { page, phase, search: sessionWord, days: days || undefined, booked: bookedOnly, lessonId: ofLesson?.id });
      if (version !== requestVersion.current) return false;
      setSessions(data.rows); setSessionTotal(data.total);
      setPickedSessions(picked => picked.filter(id => data.rows.some(row => row.id === id)));
      return true;
    } catch {
      if (version === requestVersion.current) setLoadError(true);
      return false;
    }
  };

  const loadLessons = async () => {
    if (!user) return;
    const version = ++lessonVersion.current;
    try {
      const products = await findMyLessons(user.id, { page: lessonPage, search: word, size: LESSONS_PER_PAGE, archived: away, state: lessonState || undefined, sort: lessonSort });
      if (version === lessonVersion.current) { setLessons(products.rows); setLessonTotal(products.total); setPickedLessons(picked => picked.filter(id => products.rows.some(row => row.id === id))); }
    } catch { if (version === lessonVersion.current) setLoadError(true); }
  };

  useEffect(() => {
    if (!isHydrated || !user) { if (isHydrated) setLessonsLoading(false); return; }
    setLessonsLoading(true);
    let cancelled = false;
    void loadLessons().finally(() => { if (!cancelled) setLessonsLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isHydrated, lessonPage, word, away, lessonState, lessonSort]);

  useEffect(() => {
    if (!isHydrated) return;
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true); setSessions([]);
    let cancelled = false;
    void load().finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isHydrated, page, phase, sessionWord, days, bookedOnly, ofLesson]);

  useEffect(() => {
    if (!user) return;
    const refresh = () => { void load(); void loadLessons(); };
    const supabase = createClient();
    const channel = supabase.channel(`teacher-lessons-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lesson_sessions', filter: `teacher_id=eq.${user.id}` }, refresh).subscribe();
    window.addEventListener('focus', refresh);
    return () => { window.removeEventListener('focus', refresh); void supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, page, lessonPage, phase, word, away, sessionWord, days, bookedOnly, ofLesson, lessonState, lessonSort]);

  const visibleSessions = sessions;
  const decided = (message: string) => { setAsking(null); setPickedSessions([]); setPickedLessons([]); showToast(message); void load(); void loadLessons(); };
  const cancellable = (session: MySessionRow) => session.status === 'scheduled' && new Date(session.scheduledAt).getTime() > Date.now();
  const canPick = sessions.filter(cancellable).map(session => session.id);
  const narrowed = !!sessionWord || days > 0 || bookedOnly || !!ofLesson;
  const toggle = (list: string[], id: string) => list.includes(id) ? list.filter(one => one !== id) : [...list, id];
  const select = 'h-11 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-[15px] focus:border-primary focus:outline-none';
  async function restore(id: string) {
    try { await restoreTeacherLesson(id); showToast('수업을 되살렸습니다. 다시 열려면 수정에서 공개로 바꿔 주세요.'); void loadLessons(); }
    catch (cause) { showError(cause instanceof Error ? cause.message : '수업을 되살리지 못했어요.'); }
  }

  const handleRefresh = async () => {
    setRefreshing(true);
    void loadLessons();
    if (await load()) showToast('최신 일정으로 새로고침했습니다');
    setRefreshing(false);
  };

  return (
    <UiCopy><PageContent loading={loading}>
    <>
      <main className="mx-auto min-h-screen max-w-[1200px] bg-background pb-28 font-body-md text-on-background">
        <section className="border-b border-surface-container-high bg-background px-container-margin pb-stack-md pt-stack-lg">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="font-headline-lg text-headline-lg text-on-surface">수업 관리</h1>
            <div className="flex items-center gap-2">
              <Link href="/teacher/lessons/new" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-violet-600/20 transition-colors hover:bg-violet-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-600 sm:px-6"><Plus size={20} aria-hidden="true" />수업 등록</Link>
              <button
                type="button"
                onClick={() => void handleRefresh()}
                className="flex items-center justify-center rounded-lg p-2 text-on-surface-variant transition-colors hover:bg-surface-container-high"
                aria-label="새로고침"
              >
                <span className={`material-symbols-outlined ${refreshing ? 'animate-spin' : ''}`}>refresh</span>
              </button>
            </div>
          </div>

        </section>

        <div className="px-container-margin pt-4 empty:hidden">{loadError && <p role="alert" className="rounded-xl bg-error-container/20 p-4 text-sm">수업 목록을 불러오지 못했습니다. 상단 새로고침으로 다시 시도해주세요.</p>}</div>
        <section ref={schedule} className="flex scroll-mt-20 flex-col gap-stack-md px-container-margin py-stack-md" data-my-sessions="">
          <div className="mt-2 flex items-center justify-between">
            <div className="flex w-full flex-col gap-1">
              <p className="mb-1 text-sm font-semibold text-primary">수업 일정</p>
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-primary/10 p-2.5 text-primary">
                  <span className="material-symbols-outlined text-[24px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                    event
                  </span>
                </div>
                <h2 className="break-keep font-headline-md text-headline-md font-bold text-on-surface">
                  {loadError ? '일정을 확인하지 못했습니다' : narrowed ? `조건에 맞는 일정 ${sessionTotal.toLocaleString()}개` : `일정 ${sessionTotal.toLocaleString()}개`}
                </h2>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-container p-1" role="tablist" aria-label="수업 일정 구분" data-lesson-phase={phase}>
            {([['open', '진행 중 수업'], ['done', '끝난 수업']] as const).map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={phase === key} data-lesson-phase-tab={key}
              onClick={() => { if (phase !== key) { setPhase(key); setPage(1); setPickedSessions([]); } }}
              className={`min-h-11 rounded-lg px-3 text-[15px] font-bold transition-colors ${phase === key ? 'bg-primary text-on-primary shadow-xs' : 'text-on-surface-variant hover:bg-surface-container-high'}`}>{label}</button>)}
          </div>

          {/* Narrowing the schedule: by name, by how near, by whether anyone booked, or to one lesson's sessions. */}
          <div className="flex flex-wrap items-center gap-2" data-session-filters="">
            <form role="search" className="flex min-w-0 flex-1 basis-64 items-center gap-2" onSubmit={event => { event.preventDefault(); setPage(1); setSessionWord(sessionTyped.trim()); }}>
              <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 focus-within:border-primary">
                <Search size={18} aria-hidden="true" className="shrink-0 text-on-surface-variant" />
                <input type="search" value={sessionTyped} onChange={event => setSessionTyped(event.target.value)} placeholder="일정 이름으로 검색" aria-label="일정 이름으로 검색" data-session-search="" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
              </label>
              <button type="submit" className="min-h-11 shrink-0 whitespace-nowrap rounded-xl border border-primary px-4 text-[15px] font-bold text-primary hover:bg-primary/5"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">search</span>검색</button>
            </form>
            <select aria-label="기간" value={days} onChange={event => { setPage(1); setDays(Number(event.target.value)); }} className={select} data-session-days="">
              <option value={0}>전체 기간</option>
              <option value={1}>{phase === 'open' ? '24시간 안' : '지난 24시간'}</option>
              <option value={7}>{phase === 'open' ? '7일 안' : '지난 7일'}</option>
              <option value={30}>{phase === 'open' ? '30일 안' : '지난 30일'}</option>
            </select>
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-[15px]">
              <input type="checkbox" checked={bookedOnly} onChange={event => { setPage(1); setBookedOnly(event.target.checked); }} className="h-4 w-4 accent-primary" data-session-booked="" />예약 있는 일정만
            </label>
          </div>
          {ofLesson && <p className="flex flex-wrap items-center gap-2 rounded-xl bg-primary/10 px-3 py-2 text-sm" data-session-of-lesson=""><span translate="no" aria-hidden="true" className="material-symbols-outlined text-[20px] text-primary">filter_alt</span><span className="min-w-0 flex-1"><b translate="no" className="break-words">{ofLesson.title}</b> 수업의 일정만 보는 중</span>
            <button type="button" onClick={() => { setPage(1); setOfLesson(null); }} className="inline-flex min-h-9 items-center rounded-lg border border-primary/40 px-3 font-semibold text-primary"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">close</span>모든 수업 보기</button></p>}
          {phase === 'open' && canPick.length > 0 && <div className="flex flex-wrap items-center gap-2 text-sm" data-session-bulk="">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 px-1"><input type="checkbox" className="h-4 w-4 accent-primary" checked={canPick.every(id => pickedSessions.includes(id))} onChange={event => setPickedSessions(event.target.checked ? canPick : [])} />이 페이지 모두 선택</label>
            {pickedSessions.length > 0 && <>
              <span className="font-semibold text-primary">{pickedSessions.length}개 선택</span>
              <button type="button" onClick={() => setAsking({ sessions: pickedSessions })} data-session-cancel-picked="" className="inline-flex min-h-11 items-center rounded-lg border border-error/50 px-3 font-semibold text-error hover:bg-error-container/30"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">event_busy</span>선택한 일정 취소</button>
              <button type="button" onClick={() => setPickedSessions([])} className="inline-flex min-h-11 items-center rounded-lg px-3 text-on-surface-variant"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">close</span>선택 해제</button>
            </>}
          </div>}

          {loading && <p className="py-10 text-center font-body-md text-on-surface-variant">불러오는 중...</p>}
          {!loading && !loadError && visibleSessions.length === 0 && (
            <p className="py-10 text-center font-body-md text-on-surface-variant">{narrowed ? '조건에 맞는 일정이 없습니다.' : phase === 'open' ? '예정된 수업이 없습니다.' : '끝난 수업이 없습니다.'}</p>
          )}

          {visibleSessions.map((session) => (
            <SessionCard key={session.id} session={session} onCancel={() => setAsking({ sessions: [session.id] })}
              picked={phase === 'open' && cancellable(session) ? pickedSessions.includes(session.id) : undefined} onPick={() => setPickedSessions(list => toggle(list, session.id))} />
          ))}
        </section>
      {user && <div className="px-container-margin"><ListPager page={page} count={sessions.length} total={sessionTotal} loading={loading} onPage={setPage} /></div>}
        {/* The lesson products, under the schedule: a searchable list, ten to a page, each with its copy button on the row. */}
        <section className="px-container-margin pb-6 pt-2" data-my-lessons="">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">{away ? '보관한 수업' : '등록한 수업'} <span className="text-base font-semibold text-on-surface-variant" data-my-lessons-total="">{lessonTotal.toLocaleString()}개</span></h2>
            <form role="search" className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-[420px]" onSubmit={event => { event.preventDefault(); setLessonPage(1); setWord(typed.trim()); }}>
              <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 focus-within:border-primary">
                <Search size={18} aria-hidden="true" className="shrink-0 text-on-surface-variant" />
                <input type="search" value={typed} onChange={event => setTyped(event.target.value)} placeholder="수업 이름으로 검색" aria-label="수업 이름으로 검색" data-my-lessons-search="" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
              </label>
              <button type="submit" className="min-h-11 shrink-0 whitespace-nowrap rounded-xl border border-primary px-4 text-[15px] font-bold text-primary hover:bg-primary/5"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">search</span>검색</button>
            </form>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm" data-lesson-filters="">
            {!away && <select aria-label="공개 상태" value={lessonState} onChange={event => { setLessonPage(1); setLessonState(event.target.value as '' | 'on' | 'off'); }} className={select}>
              <option value="">공개·비공개 모두</option><option value="on">공개 중</option><option value="off">비공개</option>
            </select>}
            <select aria-label="정렬" value={lessonSort} onChange={event => { setLessonPage(1); setLessonSort(event.target.value as 'new' | 'name'); }} className={select}>
              <option value="new">최근 등록순</option><option value="name">이름순</option>
            </select>
            {!away && lessons.length > 0 && <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 px-1"><input type="checkbox" className="h-4 w-4 accent-primary" checked={lessons.every(lesson => pickedLessons.includes(lesson.id))} onChange={event => setPickedLessons(event.target.checked ? lessons.map(lesson => lesson.id) : [])} />이 페이지 모두 선택</label>}
            {pickedLessons.length > 0 && <>
              <span className="font-semibold text-primary">{pickedLessons.length}개 선택</span>
              <button type="button" onClick={() => setAsking({ lessons: pickedLessons })} data-lesson-remove-picked="" className="inline-flex min-h-11 items-center rounded-lg border border-error/50 px-3 font-semibold text-error hover:bg-error-container/30"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">delete</span>선택한 수업 삭제</button>
              <button type="button" onClick={() => setPickedLessons([])} className="inline-flex min-h-11 items-center rounded-lg px-3 text-on-surface-variant"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">close</span>선택 해제</button>
            </>}
          </div>
          {lessons.length === 0 && !lessonsLoading && !loadError && <p className="py-8 text-center text-on-surface-variant">{word || lessonState ? '조건에 맞는 수업이 없습니다.' : away ? '보관한 수업이 없습니다.' : '등록한 수업이 없습니다.'}</p>}
          {lessons.length > 0 && <ul className={`mt-3 divide-y divide-outline-variant/50 overflow-hidden rounded-xl border border-outline-variant/60 bg-surface-container-lowest ${lessonsLoading ? 'opacity-60' : ''}`}>
            {lessons.map(lesson => <li key={lesson.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5" data-my-lesson="">
              {!away && <input type="checkbox" aria-label={`선택: ${lesson.title}`} className="h-4 w-4 shrink-0 accent-primary" checked={pickedLessons.includes(lesson.id)} onChange={() => setPickedLessons(list => toggle(list, lesson.id))} />}
              <Link href={`/teacher/lessons/${lesson.id}`} className="min-w-0 flex-1 basis-56 py-1 hover:text-primary">
                <h3 translate="no" className="truncate text-[16px] font-bold">{lesson.title}</h3>
                <p className="truncate text-sm text-on-surface-variant">{lesson.category} · {lesson.schedulingMode === 'request' ? '학생 신청형' : '시간 확정형'} · <Price krw={lesson.price} free="무료" />{!away && !lesson.isPublished && <span className="ml-2 rounded bg-surface-container-high px-1.5 py-0.5 text-xs font-semibold">비공개</span>}</p>
              </Link>
              <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:flex-nowrap [&>*]:flex-1 [&>*]:justify-center sm:[&>*]:flex-none" data-lesson-actions="">
              {away ? <button type="button" onClick={() => void restore(lesson.id)} data-lesson-restore="" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border border-primary px-3 text-sm font-semibold text-primary hover:bg-primary/5"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">undo</span>되살리기</button> : <>
                <button type="button" onClick={() => { setOfLesson({ id: lesson.id, title: lesson.title }); setPage(1); schedule.current?.scrollIntoView({ behavior: 'smooth' }); }} data-lesson-sessions="" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border border-outline-variant px-3 text-sm font-semibold hover:bg-surface-container"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">event</span>일정 보기</button>
                <CopyLessonButton lesson={lesson} />
                <button type="button" onClick={() => setAsking({ lessons: [lesson.id] })} data-lesson-remove="" aria-label={`삭제: ${lesson.title}`} className="inline-flex min-h-11 items-center whitespace-nowrap rounded-lg border border-error/50 px-3 text-sm font-semibold text-error hover:bg-error-container/30"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">delete</span>삭제</button>
              </>}
              </div>
            </li>)}
          </ul>}
          <ListPager page={lessonPage} count={lessons.length} total={lessonTotal} size={LESSONS_PER_PAGE} loading={lessonsLoading} onPage={setLessonPage} />
          <button type="button" data-lessons-away={String(away)} onClick={() => { setLessonPage(1); setPickedLessons([]); setLessonState(''); setAway(value => !value); }} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-on-surface-variant hover:text-primary"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">{away ? 'arrow_back' : 'inventory_2'}</span>{away ? '등록한 수업으로 돌아가기' : '보관한 수업 보기'}</button>
        </section>
        {asking && ('sessions' in asking
          ? <CancelSessionDialog sessionIds={asking.sessions} onClose={() => setAsking(null)} onDone={decided} />
          : <RemoveLessonDialog lessonIds={asking.lessons} onClose={() => setAsking(null)} onDone={decided} />)}
      </main>


    </>
    </PageContent></UiCopy>
  );
}

function SessionCard({ session, onCancel, picked, onPick }: { session: MySessionRow; onCancel: () => void; /** Ticked for cancelling together; left out when this session cannot be cancelled. */ picked?: boolean; onPick: () => void }) {
  const { lang, t } = useUiLanguage();
  const badge = BADGE_BY_TYPE[session.type];
  const { date, time } = formatDateTime(session.scheduledAt, lang);
  const ready = isToday(session.scheduledAt);
  const editHref = session.teacherLessonId ? `/teacher/lessons/edit?id=${session.teacherLessonId}` : '/teacher/lessons';
  const attendanceHref = `/teacher/lessons/attendance?session=${session.id}`;
  const cancelled = session.status === 'cancelled', upcoming = session.status === 'scheduled' && new Date(session.scheduledAt).getTime() > Date.now();

  return (
    <UiCopy><article className="group relative flex flex-col gap-4 overflow-hidden rounded-xl border border-surface-container-high bg-surface-container-lowest p-4 shadow-[0px_4px_20px_rgba(0,0,0,0.04)] transition-shadow hover:shadow-md md:flex-row md:items-center">
      <div className={`absolute left-0 top-0 h-full w-1.5 rounded-l-xl ${ACCENT_BY_TYPE[session.type]}`} />
      <div className={`flex flex-1 items-start gap-4 ${ready ? '' : 'opacity-80'}`}>
        {picked !== undefined && <input type="checkbox" aria-label={`선택: ${session.title}`} checked={picked} onChange={onPick} data-session-pick="" className="ml-2 mt-4 h-4 w-4 shrink-0 accent-primary" />}
        <div className="flex min-w-[76px] flex-col items-center">
          <span className="font-label-sm text-label-sm font-bold text-on-surface">{date}</span>
          <span className="font-label-lg text-label-lg font-bold text-on-surface">{time}</span>
        </div>
        <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${BADGE_CLASS}`}>
          <span className="material-symbols-outlined text-[24px]" style={{ fontVariationSettings: "'FILL' 1" }}>
            {BADGE_ICON_BY_TYPE[session.type]}
          </span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-center">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <h3 translate="no" className="font-label-lg text-label-lg font-bold text-on-surface">{session.title}</h3>
            <span className={`rounded px-2 py-0.5 text-xs font-bold ${BADGE_CLASS}`}>{badge}</span>
            {ready && !cancelled && <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">오늘</span>}
            {cancelled && <span className="rounded bg-error-container px-2 py-0.5 text-xs font-bold text-error" data-session-cancelled="">취소됨</span>}
          </div>
          <div className="flex flex-wrap gap-2 font-body-md text-body-md text-on-surface-variant">
            <span>{session.category ?? TYPE_LABEL_FALLBACK[session.type]}</span>
            <span aria-hidden="true">·</span>
            <span>{session.level ?? '전체 레벨'}</span>
            <span aria-hidden="true">·</span>
            <span>
              {t(`${session.enrolledCount}/${session.capacity} seats booked`, `${session.enrolledCount}/${session.capacity}명 예약`)}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-2 flex w-full flex-wrap gap-2 md:mt-0 md:w-auto md:max-w-[66%] md:shrink-0 md:justify-end">
        <Link href={editHref} className="flex-1 whitespace-nowrap rounded-lg border border-primary px-4 py-2.5 text-center text-[15px] font-bold text-primary transition-all hover:bg-primary/5 md:flex-none">
          수정
        </Link>
        <Link href={attendanceHref} className="flex-1 whitespace-nowrap rounded-lg border border-outline px-4 py-2.5 text-center text-[15px] font-bold text-on-surface transition-all hover:bg-surface-container md:flex-none">
          출석 관리
        </Link>
        <Link href={`/sessions/${session.id}`} className="inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-lg border border-outline px-4 text-sm font-semibold text-on-surface hover:bg-surface-container md:flex-none"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">folder_open</span>{t('Materials', '수업 자료')}</Link>
        {upcoming && <button type="button" onClick={onCancel} data-session-cancel="" className="inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-lg border border-error/50 px-4 text-sm font-semibold text-error hover:bg-error-container/30 md:flex-none"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">event_busy</span>일정 취소</button>}
        {(session.status === 'scheduled' || session.status === 'ongoing') && <Link href={`/teacher/classroom/${session.id}`} data-lesson-enter-classroom="" className="inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-lg bg-primary px-5 text-[15px] font-bold text-on-primary md:flex-none"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">meeting_room</span>{t('Enter classroom', '교실 입장')}</Link>}</div>
    </article></UiCopy>
  );
}
