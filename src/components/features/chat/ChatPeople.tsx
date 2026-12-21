'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useUiLanguage } from '@/lib/i18n/language';
import { showError } from '@/components/shared/AlertDialog';
import { ListPager } from '@/components/shared/ListPager';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import { getOrCreateRoom, listChatPeople, openTeacherChat, searchChatTeachers, type ChatPeopleView, type ChatPerson, type ChatTeacher } from '@/lib/queries/chat';

// Messages finds people the way a class messenger does, not only by name: everyone the member has a lesson with is
// listed under the lesson that connects them, the ones with a class coming up are brought to the top, and the search
// also reads lesson titles and levels. A teacher sees students, a student sees teachers.
// Every list here is one page from the database (20 rows, or a handful beside the chats): nothing is loaded whole.

type Role = 'teacher' | 'student';
type Translate = (english: string, korean: string) => string;

const PAGE = 20;
const LEVELS: Record<string, [string, string]> = {
  beginner: ['Beginner', '입문'], elementary: ['Elementary', '초급'], intermediate: ['Intermediate', '중급'], advanced: ['Advanced', '고급'], topik1: ['TOPIK I', 'TOPIK I'], topik2: ['TOPIK II', 'TOPIK II'],
};
const TYPES: Record<string, [string, string]> = { group: ['Group', '그룹'], '1on1': ['1:1', '1:1'], free_trial: ['Free trial', '무료 체험'] };
const WEEK = 7 * 86_400_000;

/** The words once the typing has paused, so a search asks the database once, not at every key. */
function usePaused(query: string) {
  const [words, setWords] = useState(query.trim());
  useEffect(() => { const timer = setTimeout(() => setWords(query.trim()), 300); return () => clearTimeout(timer); }, [query]);
  return words;
}

function usePeople(role: Role, userId: string, view: ChatPeopleView, words: string, page: number, size: number, enabled = true) {
  return useQuery({ queryKey: ['chat-people', role, userId, view, words, page, size], queryFn: () => listChatPeople(role, view, words, page, size), enabled, staleTime: 30_000, retry: 1,
    // The last page stays on screen while the next one loads, but never under another view: its rows are of another kind.
    placeholderData: (previous, before) => before?.queryKey[3] === view ? previous : undefined });
}

/** Opens the chat with a person, making it first if there is none yet. */
function useOpenChat(role: Role, userId: string) {
  const { t } = useUiLanguage();
  const router = useRouter();
  const [opening, setOpening] = useState<string | null>(null);
  async function open(person: { id: string; roomId: string | null }, fellowTeacher = false) {
    if (opening) return;
    setOpening(person.id);
    try {
      const room = person.roomId ?? (fellowTeacher ? await openTeacherChat(person.id) : role === 'teacher' ? await getOrCreateRoom(userId, person.id) : await getOrCreateRoom(person.id, userId));
      router.push(`/${role}/chat/${room}`);
    } catch {
      showError(t('The chat could not be opened. Please try again.', '대화를 열지 못했습니다. 다시 시도해 주세요.'));
      setOpening(null);
    }
  }
  return { opening, open };
}

/** "Today 3:00 PM", "Tomorrow 10:00 AM", "Dec 24 (Thu) 3:00 PM"; a day that has passed is given without the hour. */
function when(iso: string, lang: string, t: Translate) {
  const then = new Date(iso), now = new Date();
  const day = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((day(then) - day(now)) / 86_400_000);
  const time = then.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' });
  if (days === 0) return t('Today', '오늘') + ' ' + time;
  if (days === 1) return t('Tomorrow', '내일') + ' ' + time;
  if (days === -1) return t('Yesterday', '어제');
  const date = then.toLocaleDateString(lang, { month: 'short', day: 'numeric', weekday: 'short' });
  return days > 0 ? date + ' ' + time : date;
}

/** What a lesson says about when its class is: the next one if there is one, else the last. */
function classLine(lesson: { next: string | null; last: string | null }, lang: string, t: Translate) {
  if (lesson.next) return t('Next class ', '다음 수업 ') + when(lesson.next, lang, t);
  if (lesson.last) return t('Last class ', '지난 수업 ') + when(lesson.last, lang, t);
  return '';
}

function Face({ person, size = 'h-12 w-12' }: { person: { name: string; avatarUrl: string | null }; size?: string }) {
  return person.avatarUrl
    // eslint-disable-next-line @next/next/no-img-element
    ? <img alt="" className={`${size} shrink-0 rounded-full object-cover`} src={person.avatarUrl} />
    : <span translate="no" aria-hidden="true" className={`${size} flex shrink-0 items-center justify-center rounded-full bg-primary/10 font-label-lg text-label-lg text-primary`}>{person.name.match(/[\p{L}\p{N}]/u)?.[0] ?? '?'}</span>;
}

const rowClass = 'flex min-h-14 w-full items-center gap-3 rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-3 text-left shadow-sm transition-colors hover:bg-surface-container-low active:scale-[0.99] disabled:opacity-60 sm:gap-4 sm:p-4';

/** The end of a row: whether tapping opens the chat there is or starts one. */
function RowAction({ hasRoom, busy }: { hasRoom: boolean; busy: boolean }) {
  const { t } = useUiLanguage();
  const label = hasRoom ? t('Open chat', '대화 열기') : t('Message', '메시지 보내기');
  return (
    <span className={`flex shrink-0 items-center gap-1 whitespace-nowrap font-label-lg text-label-lg ${hasRoom ? 'text-on-surface-variant' : 'text-primary'}`}>
      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">{hasRoom ? 'chat' : 'add_comment'}</span>
      <span className="hidden sm:inline">{busy ? t('Opening…', '여는 중…') : label}</span>
      <span className="sr-only sm:hidden">{label}</span>
    </span>
  );
}

function PersonRow({ person, role, inLesson, opening, onOpen }: { person: ChatPerson; role: Role; /** Under a lesson's heading: the lesson is not named again. */ inLesson?: boolean; opening: string | null; onOpen: (person: ChatPerson) => void }) {
  const { lang, t } = useUiLanguage();
  const level = person.level ? LEVELS[person.level] : undefined;
  return (
    <li>
      <button type="button" disabled={opening !== null} onClick={() => onOpen(person)} data-chat-person={person.id} className={rowClass}>
        <Face person={person} />
        <span className="min-w-0 flex-grow">
          <span className="flex min-w-0 items-center gap-1.5">
            <ProfileFlag flag={person.flag === 'school' ? null : person.flag} symbolOnly />
            <span className="truncate text-body-lg font-bold text-on-surface"><span translate="no">{person.name}</span>{role === 'teacher' ? t('', ' 학생') : t('', '쌤')}</span>
            {level && <span className="shrink-0 rounded-md bg-tertiary/10 px-1.5 py-0.5 text-label-sm text-tertiary">{t(level[0], level[1])}</span>}
          </span>
          <span className="mt-0.5 block truncate text-body-md text-on-surface-variant">
            {!inLesson && <><span translate="no">{person.lessonTitle}</span>{person.lessons > 1 && t(` +${person.lessons - 1} more`, ` 외 ${person.lessons - 1}개`)} · </>}
            {classLine(person, lang, t)}{inLesson && person.sessions != null && t(` · ${person.sessions} booked`, ` · 예약 ${person.sessions}회`)}
          </span>
        </span>
        <RowAction hasRoom={!!person.roomId} busy={opening === person.id} />
      </button>
    </li>
  );
}

function Failed({ text, onRetry }: { text: string; onRetry: () => void }) {
  const { t } = useUiLanguage();
  return <div role="alert" className="rounded-xl bg-error/10 p-4 text-body-md text-error">{text}<button type="button" onClick={onRetry} className="ml-3 min-h-11 underline"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">refresh</span>{t('Try again', '다시 시도')}</button></div>;
}

const moreClass = 'inline-flex min-h-11 items-center rounded-lg px-3 font-label-lg text-label-lg text-primary hover:bg-surface-container-low';

/** Above the chats: the people whose class is within a week, soonest first, one tap away. Nothing is drawn when there are none. */
export function UpcomingPeople({ role, userId }: { role: Role; userId: string }) {
  const { lang, t } = useUiLanguage();
  const people = usePeople(role, userId, 'soon', '', 1, 12);
  const { opening, open } = useOpenChat(role, userId);
  const soon = (people.data ?? []).filter(person => person.next && new Date(person.next).getTime() - Date.now() < WEEK);
  if (!soon.length) return null;
  return (
    <section aria-labelledby="chat-upcoming-title" data-chat-upcoming="">
      <h2 id="chat-upcoming-title" className="mb-2 font-label-lg text-label-lg text-on-surface-variant">{role === 'teacher' ? t('Students with a class soon', '곧 수업하는 학생') : t('Teachers with a class soon', '곧 수업하는 쌤')}</h2>
      <ul className="scrollbar-hide -mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
        {soon.map(person => (
          <li key={person.id} className="shrink-0">
            <button type="button" disabled={opening !== null} onClick={() => void open(person)}
              className="flex w-[84px] flex-col items-center gap-1 rounded-xl p-2 text-center transition-colors hover:bg-surface-container-low active:scale-[0.98] disabled:opacity-60">
              <Face person={person} size="h-14 w-14" />
              <span translate="no" className="w-full truncate text-label-lg font-semibold text-on-surface">{person.name}</span>
              <span className="w-full truncate text-label-sm text-primary">{when(person.next!, lang, t)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** While searching, under the chats that matched: the first few people the words fit, by name, lesson title or level, and a way to the full, paged list. */
export function PeopleMatches({ role, userId, query, onMore }: { role: Role; userId: string; query: string; onMore?: () => void }) {
  const { t } = useUiLanguage();
  const words = usePaused(query), few = 5;
  const people = usePeople(role, userId, 'match', words, 1, few + 1, !!words);
  const { opening, open } = useOpenChat(role, userId);
  const found = words ? people.data ?? [] : [];
  if (!found.length) return null;
  return (
    <section aria-labelledby="chat-matches-title" className="space-y-stack-sm" data-chat-matches="">
      <div className="flex items-center justify-between gap-3">
        <h2 id="chat-matches-title" className="font-label-lg text-label-lg text-on-surface-variant">{role === 'teacher' ? t('Students', '학생') : t('Teachers', '쌤')}</h2>
        {found.length > few && onMore && <button type="button" onClick={onMore} className={moreClass}>{t('See all', '모두 보기')}<span translate="no" aria-hidden="true" className="material-symbols-outlined ml-1.5 align-[-5px] text-[20px]">arrow_forward</span></button>}
      </div>
      <ul className="space-y-stack-sm">{found.slice(0, few).map(person => <PersonRow key={person.id} person={person} role={role} opening={opening} onOpen={person => void open(person)} />)}</ul>
    </section>
  );
}

/** Everyone the member has a lesson with, to look through without a name, a page at a time: by lesson, by the next class, by the last class, or only those never written to. */
export function PeopleBrowser({ role, userId, query, title }: { role: Role; userId: string; query: string; title?: string }) {
  const { lang, t } = useUiLanguage();
  const words = usePaused(query);
  const [view, setView] = useState<Exclude<ChatPeopleView, 'match'>>('lesson');
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [words, view]);
  const people = usePeople(role, userId, view, words, page, PAGE);
  const { opening, open } = useOpenChat(role, userId);
  const rows = people.data ?? [];
  const them = role === 'teacher' ? t('students', '학생') : t('teachers', '쌤');
  const views: [typeof view, string][] = [['lesson', t('By lesson', '수업별')], ['soon', t('Class soon', '곧 수업')], ['recent', t('Recent class', '최근 수업')], ['new', t('Not written to', '대화 전')]];

  // A page of the lesson view comes ordered by lesson; rows of the same lesson go under one heading.
  const groups: { key: string; rows: ChatPerson[] }[] = [];
  if (view === 'lesson') for (const row of rows) {
    const last = groups.at(-1);
    if (last && last.key === row.lessonKey) last.rows.push(row); else groups.push({ key: row.lessonKey ?? row.lessonTitle, rows: [row] });
  }

  const nobody = !people.isPending && !rows.length && page === 1 && !words && view === 'lesson';
  if (title && (nobody || people.isError || (people.isPending && !rows.length))) return null;
  if (nobody) return (
    <p className="rounded-xl border border-dashed border-outline-variant bg-surface-container-lowest p-8 text-center font-body-md text-on-surface-variant">
      {role === 'teacher'
        ? t('No students yet. Once a booking is confirmed, the student shows up here and you can write to them.', '아직 수업을 예약한 학생이 없습니다. 예약이 확정되면 여기에 나타나고 바로 메시지를 보낼 수 있습니다.')
        : t('No teachers yet. Once you book a lesson, the teacher shows up here.', '아직 수업을 예약한 쌤이 없습니다. 수업을 예약하면 여기에 나타납니다.')}
    </p>
  );

  return (
    <section className="space-y-stack-md" data-chat-people="" aria-label={title ? undefined : (role === 'teacher' ? t('My students', '내 학생') : t('My teachers', '내 쌤'))}>
      {title && <h2 className="font-label-lg text-label-lg text-on-surface-variant">{title}</h2>}
      <div className="scrollbar-hide -mx-1 flex gap-2 overflow-x-auto px-1 py-1" role="group" aria-label={t('How to list', '보는 방식')}>
        {views.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)} data-chat-view={id}
            className={`min-h-10 whitespace-nowrap rounded-lg px-3.5 font-label-lg text-label-lg transition-transform active:scale-[0.98] ${view === id ? 'bg-primary text-on-primary shadow-sm' : 'bg-surface-container text-on-surface-variant'}`}>
            {label}
          </button>
        ))}
      </div>

      {people.isError ? <Failed text={t('The list could not be loaded.', '목록을 불러오지 못했습니다.')} onRetry={() => void people.refetch()} />
        : people.isPending ? <p role="status" className="py-10 text-center font-body-md text-on-surface-variant">{t('Loading…', '불러오는 중...')}</p>
        : !rows.length ? <p className="py-8 text-center font-body-md text-on-surface-variant">
            {page > 1 ? t('No more.', '더 이상 없습니다.') : words ? t(`No ${them} or lessons match.`, `맞는 ${them}이나 수업이 없습니다.`)
              : view === 'soon' ? t('No class is coming up.', '예정된 수업이 없습니다.') : view === 'recent' ? t('No class has been held yet.', '아직 진행한 수업이 없습니다.') : t(`You have written to all of your ${them}.`, `모든 ${them}과 대화를 시작했습니다.`)}
          </p>
        : view === 'lesson' ? groups.map(group => {
            const first = group.rows[0];
            return (
              <section key={group.key} aria-label={first.lessonTitle} className="space-y-stack-sm" data-chat-lesson="">
                <header className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h3 translate="no" className="min-w-0 truncate text-body-lg font-bold text-on-surface">{first.lessonTitle}</h3>
                  {first.lessonType && TYPES[first.lessonType] && <span className="shrink-0 rounded-md bg-secondary-container px-1.5 py-0.5 text-label-sm text-on-secondary-container">{t(TYPES[first.lessonType][0], TYPES[first.lessonType][1])}</span>}
                  <span className="text-label-sm text-on-surface-variant">{classLine({ next: first.lessonNext ?? null, last: first.lessonLast ?? null }, lang, t)} · {t(`${first.lessonMembers} ${them}`, `${first.lessonMembers}명`)}</span>
                </header>
                <ul className="grid gap-stack-sm lg:grid-cols-2">{group.rows.map(person => <PersonRow key={person.id} person={person} role={role} inLesson opening={opening} onOpen={person => void open(person)} />)}</ul>
              </section>
            );
          })
        : <ul className="grid gap-stack-sm lg:grid-cols-2">{rows.map(person => <PersonRow key={person.id} person={person} role={role} opening={opening} onOpen={person => void open(person)} />)}</ul>}
      <ListPager page={page} count={rows.length} size={PAGE} loading={people.isFetching} onPage={setPage} />
    </section>
  );
}

/**
 * The school's teachers, to find one to write to, a page at a time. A teacher writes to a fellow teacher; a student to
 * any teacher. The words are looked for in the name, the introduction, the specialties and the lesson titles, so a
 * teacher can be found by what they teach. With `few` it is a short part of a search result: it draws nothing when
 * nobody fits and leads to the full list when there are more.
 */
export function TeacherFinder({ role, userId, query, title, few, exclude = [], onMore, moreHref }: { role: Role; userId: string; query: string; title?: string; few?: number; /** People already listed elsewhere on the screen. */ exclude?: string[]; onMore?: () => void; moreHref?: string }) {
  const { t } = useUiLanguage();
  const words = usePaused(query);
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [words]);
  const size = few ? Math.min(50, few + 1 + exclude.length) : PAGE;
  const teachers = useQuery({ queryKey: ['chat-teachers', userId, words, few ? 1 : page, size], queryFn: () => searchChatTeachers(words, few ? 1 : page, size), enabled: !few || !!words, staleTime: 30_000, retry: 1, placeholderData: previous => previous });
  const { opening, open } = useOpenChat(role, userId);
  const rows = teachers.data ?? [];
  const left = few ? rows.filter(teacher => !exclude.includes(teacher.id)) : rows;
  const found = few ? left.slice(0, few) : left;

  if (few && (!words || !found.length)) return null;
  return (
    <section className="space-y-stack-sm" data-chat-teachers="" aria-label={title ? undefined : t('Teachers', '쌤')}>
      {title && <div className="flex items-center justify-between gap-3">
        <h2 className="font-label-lg text-label-lg text-on-surface-variant">{title}</h2>
        {few && left.length > few && (onMore ? <button type="button" onClick={onMore} className={moreClass}>{t('See all', '모두 보기')}<span translate="no" aria-hidden="true" className="material-symbols-outlined ml-1.5 align-[-5px] text-[20px]">arrow_forward</span></button>
          : moreHref ? <Link href={moreHref} className={moreClass}>{t('See all', '모두 보기')}</Link> : null)}
      </div>}
      {!title && <p className="text-body-md text-on-surface-variant">{t('Find a teacher by name, specialty or lesson title.', '이름을 몰라도 전문 분야나 수업 이름으로 쌤을 찾을 수 있습니다.')}</p>}
      {teachers.isError ? <Failed text={t('The teachers could not be loaded.', '쌤 목록을 불러오지 못했습니다.')} onRetry={() => void teachers.refetch()} />
        : teachers.isPending ? <p role="status" className="py-10 text-center font-body-md text-on-surface-variant">{t('Loading…', '불러오는 중...')}</p>
        : !found.length ? <p className="py-8 text-center font-body-md text-on-surface-variant">{page > 1 ? t('No more.', '더 이상 없습니다.') : words ? t('No teacher matches.', '맞는 쌤이 없습니다.') : t('No other teachers yet.', '아직 다른 쌤이 없습니다.')}</p>
        : <ul className="grid gap-stack-sm lg:grid-cols-2">
          {found.map((teacher: ChatTeacher) => (
            <li key={teacher.id}>
              <button type="button" disabled={opening !== null} onClick={() => void open(teacher, role === 'teacher')} data-chat-teacher={teacher.id} className={rowClass}>
                <Face person={teacher} />
                <span className="min-w-0 flex-grow">
                  <span className="block truncate text-body-lg font-bold text-on-surface"><span translate="no">{teacher.name}</span>{t('', '쌤')}</span>
                  <span translate="no" className="mt-0.5 block truncate text-body-md text-on-surface-variant">{teacher.specialties.length ? teacher.specialties.join(' · ') : teacher.headline ?? ''}</span>
                </span>
                <RowAction hasRoom={!!teacher.roomId} busy={opening === teacher.id} />
              </button>
            </li>
          ))}
        </ul>}
      {!few && <ListPager page={page} count={rows.length} size={PAGE} loading={teachers.isFetching} onPage={setPage} />}
    </section>
  );
}
