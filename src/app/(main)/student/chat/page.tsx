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
import { subscribeToNotifications } from '@/lib/queries/notifications';
import { MessageTabs } from '@/components/campus/FriendMessages';
import { PeopleBrowser, TeacherFinder } from '@/components/features/chat/ChatPeople';

const FILTERS = ['전체', '읽지 않음'] as const;

function formatTime(iso: string | null, locale: string) {
  if (!iso) return '';
  const date = new Date(iso);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) return date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  return date.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

export default function ChatListPage() {
  const { lang, t } = useUiLanguage();
  const [page, setPage] = useState(1);
  const user = useAuthStore((s) => s.user);
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const [activeFilter, setActiveFilter] = useState<(typeof FILTERS)[number]>('전체');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [rooms, setRooms] = useState<ChatRoomSummary[]>([]);
  const [live, setLive] = useState(0);
  const seenLive = useRef(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isHydrated) return;
    if (!user) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    // A live refresh keeps the current list on screen instead of flashing the loading state.
    const refresh = seenLive.current !== live;
    seenLive.current = live;
    if (!refresh) { setLoading(true); setRooms([]); }

    listChatRooms(user.id, 'student', page, query, activeFilter === '읽지 않음')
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, isHydrated, page, query, activeFilter, live]);

  // New messages arrive as notifications; reload the list so preview, order and unread badge follow.
  useEffect(() => {
    if (!user) return;
    return subscribeToNotifications(user.id, (notification) => {
      if (notification.type === 'chat_message') setLive(value => value + 1);
    });
  }, [user]);

  const filteredChats = rooms;

  return (
    <UiCopy><PageContent loading={loading}>
    <div className="min-h-screen bg-background pb-24 font-body-md text-on-background">
      <div className="sticky top-0 z-50 flex items-center justify-between bg-surface/80 px-container-margin py-4 shadow-sm backdrop-blur-md">
        <h1 className="font-headline-lg-mobile text-headline-lg-mobile text-primary">채팅</h1>
        <button
          type="button"
          onClick={() => setSearchOpen((prev) => !prev)}
          aria-pressed={searchOpen}
          className="flex h-10 w-10 items-center justify-center rounded-lg transition-transform hover:bg-surface-container active:scale-[0.98]"
          aria-label="검색"
        >
          <span className="material-symbols-outlined text-on-surface-variant">{searchOpen ? 'close' : 'search'}</span>
        </button>
      </div>

      <MessageTabs>
      <main className="pb-24 pt-4">
        {searchOpen && (
          <div className="mb-4 px-container-margin">
            <input
              autoFocus
              type="text"
              value={query}
              maxLength={100} onChange={(event) => { setPage(1); setQuery(event.target.value); }}
              placeholder={t('Teacher, lesson or message', '쌤 이름, 수업 이름, 메시지 검색')}
              aria-label={t('Search by teacher, lesson or message', '쌤 이름, 수업 이름, 메시지 검색')}
              className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-4 py-2.5 font-body-md text-body-md focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
        )}

        <div className="mb-6 px-container-margin">
          <div className="scrollbar-hide flex gap-2 overflow-x-auto py-2">
            {FILTERS.map((filter) => {
              const active = activeFilter === filter;
              return (
                <button
                  key={filter}
                  type="button"
                  onClick={() => { setPage(1); setActiveFilter(filter); }}
                  className={`whitespace-nowrap rounded-lg px-4 py-2 font-label-lg transition-transform active:scale-[0.98] ${
                    active
                      ? 'bg-primary text-on-primary shadow-sm shadow-primary/25'
                      : 'bg-surface-container text-on-surface-variant'
                  }`}
                >
                  {filter}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col space-y-2 px-container-margin">
          {isHydrated && !user && <p className="py-10 text-center font-body-md text-on-surface-variant">로그인 후 채팅을 이용할 수 있습니다.</p>}
          {user && loading && <p className="py-10 text-center font-body-md text-on-surface-variant">불러오는 중...</p>}
          {user && !loading && filteredChats.length === 0 && (
            <div className="flex flex-col items-center gap-4 py-10 text-center">
              <p className="font-body-md text-on-surface-variant">
                {query.trim() || activeFilter !== '전체' ? '조건에 맞는 채팅 내역이 없습니다.' : '채팅 내역이 없습니다. 쌤 프로필에서 대화를 시작해보세요.'}
              </p>
              {!query.trim() && activeFilter === '전체' && <Link href="/student/teachers" className="inline-flex min-h-11 items-center rounded-lg bg-primary px-5 font-label-lg text-label-lg text-on-primary">쌤 찾아보기</Link>}
            </div>
          )}
          {filteredChats.map((room) => (
            <Link
              key={room.id}
              href={`/student/chat/${room.id}`}
              className="group relative flex cursor-pointer items-center gap-4 rounded-xl border border-transparent bg-surface-container-lowest p-4 shadow-[0_4px_20px_rgba(0,0,0,0.04)] transition-all hover:border-outline-variant active:scale-[0.98]"
            >
              <div className="relative flex-shrink-0">
                {room.otherUserAvatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="h-14 w-14 rounded-full border-2 border-surface-container object-cover" src={room.otherUserAvatar} alt={room.otherUserName} />
                ) : (
                  <div translate="no" className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 font-headline-md text-headline-md text-primary">
                    {room.otherUserName.slice(0, 1)}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-grow">
                <div className="mb-1 flex items-baseline justify-between">
                  <h3 className="truncate font-headline-md text-headline-md text-on-surface">{room.otherUserName}쌤</h3>
                  <span className="font-label-sm text-label-sm text-on-surface-variant">{formatTime(room.lastMessageAt, lang)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <p translate={room.lastMessagePreview ? 'no' : undefined} className={`truncate font-body-md text-body-md text-on-surface-variant ${room.unreadCount ? 'font-semibold' : ''}`}>
                    {room.lastMessagePreview ?? '대화를 시작해보세요'}
                  </p>
                  {room.unreadCount > 0 && (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-secondary text-xs font-bold text-white shadow-sm">
                      {room.unreadCount}
                    </span>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
        {user && page === 1 && activeFilter === '전체' && <div className="mt-6 px-container-margin">
          {query.trim() ? <TeacherFinder role="student" userId={user.id} query={query} title={t('Teachers', '쌤')} few={5} exclude={rooms.map(room => room.otherUserId)} moreHref="/student/teachers" /> : <PeopleBrowser role="student" userId={user.id} query="" title={t('Teachers from your lessons', '수업으로 만난 쌤')} />}
        </div>}

        <Link
          href="/student/teachers"
          className="fixed bottom-24 right-6 z-10 flex h-14 w-14 items-center justify-center rounded-full primary-gradient text-white shadow-lg shadow-primary/30 transition-transform active:scale-[0.98]"
          aria-label="쌤 찾아 새 채팅 시작하기"
        >
          <span className="material-symbols-outlined text-3xl">chat_add_on</span>
        </Link>
      {user && <ListPager page={page} count={rooms.length} loading={loading} onPage={setPage} />}
      </main>
      </MessageTabs>
    </div>
    </PageContent></UiCopy>
  );
}
