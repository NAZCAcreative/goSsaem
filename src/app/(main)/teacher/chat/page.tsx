'use client';
import { useUiLanguage } from '@/lib/i18n/language';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { showError } from '@/components/shared/AlertDialog';

import { PageContent } from '@/components/shared/PageContent';
import Link from 'next/link';
import { ListPager } from '@/components/shared/ListPager';
import { useEffect, useRef, useState } from 'react';
import { listChatRooms, type ChatRoomSummary } from '@/lib/queries/chat';
import { useAuthStore } from '@/stores/auth-store';
import { PeopleBrowser, PeopleMatches, TeacherFinder, UpcomingPeople } from '@/components/features/chat/ChatPeople';

function formatTime(iso: string | null, locale: string) {
  if (!iso) return '';
  const date = new Date(iso);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) return date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  return date.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

export default function TeacherChatPage() {
  const { lang, t } = useUiLanguage();
  const [page, setPage] = useState(1);
  const user = useAuthStore((s) => s.user);
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const [query, setQuery] = useState('');
  const [rooms, setRooms] = useState<ChatRoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'chats' | 'people' | 'teachers'>('chats');

  useEffect(() => {
    if (!isHydrated) return;
    if (!user) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setRooms([]);

    listChatRooms(user.id, 'teacher', page, query)
      .then((data) => {
        if (!cancelled) setRooms(data);
      })
      .catch(() => {
        if (!cancelled) showError('채팅 목록을 불러오지 못했습니다');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, isHydrated, page, query]);

  const filteredRooms = rooms;

  return (
    <UiCopy><PageContent loading={loading}>
    <main className="mx-auto min-h-screen max-w-[1200px] space-y-stack-md bg-background px-container-margin pb-28 pt-stack-lg font-body-md text-on-background">
      <section>
        <div className="mb-stack-md flex items-center justify-between">
          <h1 className="font-headline-lg text-headline-lg text-on-surface">메시지</h1>
          <button
            type="button"
            onClick={() => setTab('people')}
            className="flex min-h-11 items-center gap-1.5 rounded-lg px-3 font-label-lg text-label-lg text-primary transition-colors hover:bg-surface-container-high active:scale-[0.98]"
          >
            <span className="material-symbols-outlined" aria-hidden="true">edit_square</span>
            {t('New message', '새 메시지')}
          </button>
        </div>

        <label className="mb-stack-lg flex items-center rounded-xl border border-surface-variant bg-surface-container-lowest p-2 shadow-sm transition-all focus-within:ring-2 focus-within:ring-primary/20">
          <span className="material-symbols-outlined ml-2 mr-2 text-outline">search</span>
          <input
            ref={inputRef}
            className="w-full border-none bg-transparent text-left text-body-md text-on-surface placeholder:text-outline-variant focus:ring-0"
            placeholder={tab === 'teachers' ? t('Teacher, specialty or lesson', '쌤 이름, 전문 분야, 수업 이름 검색') : t('Student, teacher, lesson or message', '이름, 수업 이름, 메시지 검색')}
            aria-label={t('Search people, lessons and messages', '이름, 수업 이름, 메시지 검색')}
            type="text"
            value={query}
            maxLength={100} onChange={(event) => { setPage(1); setQuery(event.target.value); }}
          />
        </label>

        <div className="flex gap-2" role="tablist" aria-label={t('Messages', '메시지')}>
          {([['chats', t('Chats', '대화')], ['people', t('My students', '내 학생')], ['teachers', t('Teachers', '쌤')]] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} data-chat-tab={id}
              className={`min-h-11 flex-1 rounded-lg px-4 font-label-lg text-label-lg transition-transform active:scale-[0.98] sm:flex-none ${tab === id ? 'bg-primary-container text-on-primary-container' : 'bg-surface-container text-on-surface-variant'}`}>
              {label}
            </button>
          ))}
        </div>
      </section>

      {tab === 'teachers' ? (user ? <TeacherFinder role="teacher" userId={user.id} query={query} /> : null) : tab === 'people' ? (user ? <PeopleBrowser role="teacher" userId={user.id} query={query} /> : null) : <>
      {user && !query.trim() && page === 1 && <UpcomingPeople role="teacher" userId={user.id} />}

      <ul className="space-y-stack-sm">
        {isHydrated && !user && <li className="py-10 text-center font-body-md text-on-surface-variant">로그인 후 채팅을 이용할 수 있습니다.</li>}
        {user && loading && <li className="py-10 text-center font-body-md text-on-surface-variant">불러오는 중...</li>}
        {user && !loading && filteredRooms.length === 0 && (
          <li className="flex flex-col items-center gap-4 py-10 text-center font-body-md text-on-surface-variant">
            {query.trim() ? '검색 조건에 맞는 대화가 없습니다.' : '아직 대화가 없습니다. 내 학생에서 수업별로 학생을 찾거나, 쌤 탭에서 다른 쌤을 찾아 먼저 메시지를 보내 보세요.'}
            {!query.trim() && <button type="button" onClick={() => setTab('people')} className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 font-label-lg text-label-lg text-on-primary"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">groups</span>내 학생 보기</button>}
          </li>
        )}
        {filteredRooms.map((room) => (
          <li key={room.id}>
            <Link
              href={`/teacher/chat/${room.id}`}
              className="group flex w-full cursor-pointer items-start gap-4 rounded-xl bg-surface-container-lowest p-4 text-left shadow-sm transition-colors hover:bg-surface-container-low active:scale-[0.99]"
            >
              <div className="relative shrink-0">
                {room.otherUserAvatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img alt={`${room.otherUserName} 아바타`} className="h-12 w-12 rounded-full border-2 border-surface-bright object-cover shadow-sm transition-colors group-hover:border-primary" src={room.otherUserAvatar} />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 font-label-lg text-label-lg text-primary">
                    {room.otherUserName.slice(0, 1)}
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-grow">
                <div className="mb-1 flex items-baseline justify-between">
                  <h2 className="truncate font-headline-md text-body-lg font-bold text-on-surface"><span translate="no">{room.otherUserName}</span>{room.peer ? t('', '쌤') : t('', ' 학생')}</h2>
                  <span className={`ml-2 whitespace-nowrap text-label-sm ${room.unreadCount ? 'font-semibold text-primary' : 'text-outline-variant'}`}>
                    {formatTime(room.lastMessageAt, lang)}
                  </span>
                </div>
                <p className={`truncate text-body-md ${room.unreadCount ? 'font-medium text-on-surface' : 'text-on-surface-variant'}`}>
                  {room.lastMessagePreview != null ? <span translate="no">{room.lastMessagePreview}</span> : '대화를 시작해보세요'}
                </p>
              </div>

              <div className="flex shrink-0 self-stretch">
                {room.unreadCount > 0 && (
                  <span className="mt-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-secondary-container px-1.5 text-label-sm font-bold text-on-secondary-container shadow-sm">
                    {room.unreadCount}
                  </span>
                )}
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {user && page === 1 && <PeopleMatches role="teacher" userId={user.id} query={query} onMore={() => setTab('people')} />}
      {user && page === 1 && query.trim() && <TeacherFinder role="teacher" userId={user.id} query={query} title={t('Teachers', '쌤')} few={5} exclude={rooms.filter(room => room.peer).map(room => room.otherUserId)} onMore={() => setTab('teachers')} />}
    {user && <ListPager page={page} count={rooms.length} loading={loading} onPage={setPage} />}
      </>}
      </main>
    </PageContent></UiCopy>
  );
}
