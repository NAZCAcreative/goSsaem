'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useUiLanguage } from '@/lib/i18n/language';

import Link from 'next/link';
import { ListPager } from './ListPager';
import { PageContent } from './PageContent';
import { useEffect, useRef, useState } from 'react';
import {
  iconForNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToNotifications,
  type NotificationRow,
} from '@/lib/queries/notifications';
import { useAuthStore } from '@/stores/auth-store';

// The notification table also stores original messages, class titles, and staff replies.
const originalBodyTitles = new Set([
  '곧 수업이 시작돼요', '곧 수업이 시작됩니다', '수업 예약이 확정되었습니다', '수업 링크를 등록해주세요',
  '수업 출석을 확정해주세요', '계정 이용 상태 안내', '출금 처리 상태가 변경되었습니다',
  '예약 요청이 처리되었습니다', '예약 변경 내역을 확인해주세요',
]);

function hasOriginalBody(row: NotificationRow) {
  if (row.type === 'chat_message') return !row.title.startsWith('[푸시 테스트]') && row.body !== '파일을 보냈습니다';
  return originalBodyTitles.has(row.title);
}

type AlertSlide = {
  id: string;
  icon: string;
  title: string;
  description: string;
  time: string;
  href: string;
  tone: string;
  badge: string;
};

const REQUIRED_ALERTS: AlertSlide[] = [
  {
    id: 'lesson-reminder',
    icon: 'notifications_active',
    title: '수업 10분 전 알림',
    description: '예약한 수업이 시작되기 10분 전에 알려드립니다. 입장 준비를 확인하세요.',
    time: '수업 10분 전',
    href: '/student/bookings',
    tone: 'from-[#ff803c] to-[#ff4949]',
    badge: '수업',
  },
  {
    id: 'booking-status',
    icon: 'event_available',
    title: '예약 승인/변경 알림',
    description: '예약 확정, 시간 변경, 취소 요청이 생기면 바로 알려드립니다.',
    time: '실시간',
    href: '/student/bookings',
    tone: 'from-[#121d64] to-[#253594]',
    badge: '예약',
  },
  {
    id: 'chat-message',
    icon: 'chat_bubble',
    title: '채팅 메시지 알림',
    description: '쌤이 보낸 수업 준비 메시지와 링크를 놓치지 않게 해줍니다.',
    time: '실시간',
    href: '/student/chat',
    tone: 'from-[#ff6b52] to-[#ff8c42]',
    badge: '채팅',
  },
  {
    id: 'payment-status',
    icon: 'payments',
    title: '결제/환불 알림',
    description: '결제 성공, 실패, 환불 처리 상태를 안전하게 확인할 수 있습니다.',
    time: '결제·환불 시',
    href: '/student/payment-history',
    tone: 'from-[#1c2a7a] to-[#ff6b52]',
    badge: '결제',
  },
  {
    id: 'teacher-settlement',
    icon: 'account_balance_wallet',
    title: '정산/출금 알림',
    description: '쌤 계정의 정산 완료와 출금 신청 결과를 알려드립니다.',
    time: '매주 월요일',
    href: '/teacher/settlement',
    tone: 'from-[#d97706] to-[#f59e0b]',
    badge: '정산',
  },
];

// The cards explain each alert type; every role only sees its own, with links inside its own area.
const TEACHER_ALERT_LINKS: Record<string, string> = {
  'lesson-reminder': '/teacher/lessons',
  'booking-status': '/teacher/lessons',
  'chat-message': '/teacher/chat',
  'payment-status': '/teacher/settlement',
};
function alertsForRole(teacher: boolean): AlertSlide[] {
  if (!teacher) return REQUIRED_ALERTS.filter(alert => alert.id !== 'teacher-settlement');
  return REQUIRED_ALERTS.map(alert => ({ ...alert, href: TEACHER_ALERT_LINKS[alert.id] ?? alert.href }));
}

function formatRelativeTime(iso: string, locale: 'en' | 'ko') {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return locale === 'en' ? 'Just now' : '방금 전';
  const relative = new Intl.RelativeTimeFormat(locale);
  if (minutes < 60) return relative.format(-minutes, 'minute');
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return relative.format(-hours, 'hour');
  const days = Math.floor(hours / 24);
  if (days < 7) return relative.format(-days, 'day');
  return new Date(iso).toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}

type NotificationCenterContentProps = {
  compact?: boolean;
  onNavigate?: () => void;
};

export function NotificationCenterContent({ compact = false, onNavigate }: NotificationCenterContentProps) {
  const { lang } = useUiLanguage();
  const [page, setPage] = useState(1);
  const user = useAuthStore((s) => s.user);
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [alerts, setAlerts] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const slides = alertsForRole(user?.role === 'teacher');

  useEffect(() => {
    if (!isHydrated) return;
    if (!user) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true); setAlerts([]); setFailed(false);

    listNotifications(user.id, 20, page)
      .then((data) => {
        if (cancelled) return;
        setAlerts(data);
        // Opening the bell counts as seeing them: keep the highlight for this visit, clear the dot for the next.
        if (compact && page === 1 && data.some(row => !row.isRead)) void markAllNotificationsRead(user.id).catch(() => {});
      })
      .catch(() => { if (!cancelled) setFailed(true); })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const unsubscribe = subscribeToNotifications(user.id, (notification) => {
      if (page === 1) setAlerts((prev) => [notification, ...prev.filter(row => row.id !== notification.id)].slice(0, 20));
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [user, isHydrated, page, attempt, compact]);

  const handleMarkAllRead = async () => {
    if (!user) return;
    setAlerts((prev) => prev.map((alert) => ({ ...alert, isRead: true })));
    try {
      await markAllNotificationsRead(user.id);
    } catch {
      // 실패해도 다음 조회 시 실제 상태로 재동기화된다.
    }
  };

  const hasUnread = alerts.some((alert) => !alert.isRead);

  const moveTo = (index: number) => {
    const boundedIndex = Math.max(0, Math.min(index, slides.length - 1));
    const scroller = scrollerRef.current;
    const slide = scroller?.children.item(boundedIndex) as HTMLElement | null;

    slide?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    setActiveIndex(boundedIndex);
  };

  return (
    <UiCopy><PageContent loading={loading} compact={compact}>
    <div className={`flex flex-col ${compact ? 'gap-stack-lg' : 'gap-section-gap'}`}>
      <section className="flex flex-col gap-stack-sm">
        <p className="font-label-lg text-label-lg text-primary">필수 알림</p>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className={`${compact ? 'font-headline-md text-headline-md' : 'font-headline-lg text-headline-lg'} text-on-surface`}>
              놓치면 안 되는 알림
            </h1>
            <p className="mt-1 font-body-md text-body-md text-on-surface-variant">
              수업, 예약, 채팅, 결제 상태를 슬라이드로 빠르게 확인하세요.
            </p>
          </div>
          {!compact && <Link
            href="/notification-settings"
            onClick={onNavigate}
            className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-outline-variant px-4 py-2 font-label-lg text-label-lg text-on-surface-variant transition-colors hover:bg-surface-container-low"
          >
            <span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">settings</span>알림 설정
          </Link>}
        </div>
      </section>

      <section className="relative">
        <div
          ref={scrollerRef}
          onScroll={(event) => {
            const target = event.currentTarget;
            const nextIndex = Math.round(target.scrollLeft / Math.max(target.clientWidth, 1));
            setActiveIndex(Math.max(0, Math.min(nextIndex, slides.length - 1)));
          }}
          className="flex snap-x snap-mandatory overflow-x-auto scroll-smooth rounded-xl scrollbar-hide"
        >
          {slides.map((alert) => (
            <article key={alert.id} className="w-full shrink-0 snap-center">
              <Link
                href={alert.href}
                onClick={onNavigate}
                className={`flex ${compact ? 'min-h-[220px]' : 'min-h-[260px]'} flex-col justify-between rounded-xl bg-gradient-to-br ${
                  alert.tone
                } p-6 text-white shadow-[0_14px_34px_rgba(18,29,100,0.18)] transition-transform active:scale-[0.99]`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/18">
                    <span className="material-symbols-outlined text-[28px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                      {alert.icon}
                    </span>
                  </div>
                  <span className="rounded-full bg-white/18 px-3 py-1 font-label-sm text-label-sm">{alert.badge}</span>
                </div>
                <div>
                  <p className="mb-2 font-label-lg text-label-lg text-white/80">{alert.time}</p>
                  <h2 className={`${compact ? 'font-headline-md text-headline-md' : 'font-headline-lg text-headline-lg'}`}>
                    {alert.title}
                  </h2>
                  <p className="mt-2 max-w-2xl font-body-md text-body-md text-white/88">{alert.description}</p>
                </div>
                <div className="flex items-center justify-between pt-6">
                  <span className="font-label-lg text-label-lg">자세히 보기</span>
                  <span className="material-symbols-outlined">arrow_forward</span>
                </div>
              </Link>
            </article>
          ))}
        </div>

        <div className="mt-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => moveTo(activeIndex - 1)}
            disabled={activeIndex <= 0}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-outline-variant bg-surface-container-lowest text-on-surface-variant shadow-sm transition-colors disabled:opacity-40 hover:bg-surface-container-low active:scale-[0.98]"
            aria-label="이전 알림"
          >
            <span className="material-symbols-outlined">chevron_left</span>
          </button>
          <div className="flex items-center gap-2">
            {slides.map((alert, index) => (
              <button
                key={alert.id}
                type="button"
                onClick={() => moveTo(index)}
                className="grid h-9 min-w-9 place-items-center"
                aria-label={`${index + 1}번째 알림으로 이동`}
              ><span aria-hidden="true" className={`block h-2.5 rounded-lg transition-all ${activeIndex === index ? 'w-7 bg-primary' : 'w-2.5 bg-outline-variant'}`} /></button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => moveTo(activeIndex + 1)}
            disabled={activeIndex >= slides.length - 1}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-outline-variant bg-surface-container-lowest text-on-surface-variant shadow-sm transition-colors disabled:opacity-40 hover:bg-surface-container-low active:scale-[0.98]"
            aria-label="다음 알림"
          >
            <span className="material-symbols-outlined">chevron_right</span>
          </button>
        </div>
      </section>

      <section className="rounded-xl bg-surface-container-lowest p-5 shadow-[0_4px_20px_rgba(0,0,0,0.04)]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-headline-md text-headline-md text-on-surface">최근 알림</h2>
          <button
            type="button"
            onClick={() => void handleMarkAllRead()}
            className="font-label-lg text-label-lg text-primary transition-opacity hover:opacity-80 active:scale-[0.98] disabled:text-outline"
            disabled={!hasUnread}
          >
            <span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">done_all</span>{hasUnread ? '모두 읽음' : '읽음 완료'}
          </button>
        </div>
        {!user && <p className="py-6 text-center font-body-md text-on-surface-variant">로그인 후 알림을 확인할 수 있습니다.</p>}
        {user && loading && <p className="py-6 text-center font-body-md text-on-surface-variant">불러오는 중...</p>}
        {user && !loading && failed && (
          <p className="flex flex-wrap items-center justify-center gap-3 py-6 text-center font-body-md text-on-surface-variant">
            알림을 불러오지 못했습니다.
            <button type="button" className="min-h-11 font-label-lg text-label-lg text-primary underline" onClick={() => setAttempt(value => value + 1)}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">refresh</span>다시 시도</button>
          </p>
        )}
        {user && !loading && !failed && alerts.length === 0 && (
          <p className="py-6 text-center font-body-md text-on-surface-variant">아직 알림이 없습니다.</p>
        )}
        <div className="divide-y divide-surface-container">
          {alerts.map((alert) => (
            <Link
              key={alert.id}
              href={alert.linkUrl ?? '/notifications'}
              onClick={() => {
                if (!alert.isRead) {
                  setAlerts(prev => prev.map(row => row.id === alert.id ? { ...row, isRead: true } : row));
                  void markNotificationRead(alert.id).catch(() => {});
                }
                onNavigate?.();
              }}
              className={`flex gap-3 rounded-lg px-2 py-4 transition-colors first:pt-0 last:pb-0 hover:bg-surface-container-low/60 ${
                !alert.isRead ? 'bg-primary-fixed/25' : 'bg-transparent'
              }`}
            >
              <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-fixed text-primary">
                <span className="material-symbols-outlined text-[22px]">{iconForNotification(alert.type)}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-start justify-between gap-3">
                  <span className="flex items-center gap-2 font-label-lg text-label-lg text-on-surface">
                    {!alert.isRead ? <span className="h-2 w-2 rounded-full bg-error" aria-hidden="true" /> : null}
                    {alert.title}
                  </span>
                  <span className="shrink-0 font-label-sm text-label-sm text-outline">{formatRelativeTime(alert.createdAt, lang)}</span>
                </span>
                {alert.body && <span translate={hasOriginalBody(alert) ? 'no' : undefined} className="mt-1 block font-body-md text-body-md text-on-surface-variant">{alert.body}</span>}
              </span>
            </Link>
          ))}
        </div>
      </section>
      {user && <ListPager page={page} count={alerts.length} loading={loading} onPage={setPage} />}
    </div>
    </PageContent></UiCopy>
  );
}

export function NotificationLayer({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, open]);

  return (
    <UiCopy><div className={`fixed inset-0 z-[90] ${open ? 'visible pointer-events-auto' : 'invisible pointer-events-none'}`} aria-hidden={!open}>
      <button
        type="button"
        aria-label="알림 닫기"
        onClick={onClose}
        className={`absolute inset-0 bg-black/35 transition-opacity duration-200 ${open ? 'opacity-100' : 'opacity-0'}`}
      />
      <aside
        className={`absolute right-0 top-0 flex h-dvh w-full max-w-[440px] flex-col bg-background shadow-[-14px_0_36px_rgba(25,28,31,0.18)] transition-transform duration-300 ease-out ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
        role="dialog"
        aria-modal="true"
        aria-label="알림"
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-outline-variant/50 bg-white/90 px-container-margin backdrop-blur-md">
          <h2 className="font-headline-md text-headline-md text-on-surface">알림</h2>
          <div className="flex items-center gap-1">
            <Link
              href="/notification-settings"
              onClick={onClose}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-low"
            >
              <span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">settings</span>알림 설정
            </Link>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container-low active:scale-[0.98]"
            aria-label="닫기"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-container-margin py-stack-lg pb-28">
          <NotificationCenterContent compact onNavigate={onClose} />
        </div>
      </aside>
    </div></UiCopy>
  );
}
