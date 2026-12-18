'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { showError } from '@/components/shared/AlertDialog';

import { PageContent } from '@/components/shared/PageContent';
import Link from 'next/link';
import { ListPager } from '@/components/shared/ListPager';
import { useEffect, useState } from 'react';
import { listMyEnrollments, type MyEnrollment } from '@/lib/queries/bookings';
import { useAuthStore } from '@/stores/auth-store';
import { useTimeZone } from '@/lib/use-time-zone';
import { formatLessonTime } from '@/lib/time';
import { LessonRoomLink } from '@/components/campus/LessonRoomLink';
import { useUiLanguage } from '@/lib/i18n/language';

const STATUS_LABEL: Record<string, { label: string; className: string }> = {
  pending_payment: { label: '결제 대기', className: 'bg-secondary-fixed text-secondary' },
  confirmed: { label: '예약 확정', className: 'bg-primary-fixed text-primary' },
  completed: { label: '수업 완료', className: 'bg-surface-container-high text-on-surface-variant' },
  cancelled: { label: '취소됨', className: 'bg-error-container/20 text-error' },
  no_show: { label: '불참', className: 'bg-error-container/20 text-error' },
};

export default function MyBookingsListPage() {
  const zone = useTimeZone(), { t, lang } = useUiLanguage();
  const [page, setPage] = useState(1);
  const user = useAuthStore((s) => s.user);
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const [bookings, setBookings] = useState<MyEnrollment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isHydrated) return;
    if (!user) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setBookings([]);

    listMyEnrollments(user.id, page)
      .then((data) => {
        if (!cancelled) setBookings(data);
      })
      .catch(() => {
        if (!cancelled) showError('예약 내역을 불러오지 못했습니다');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user, isHydrated, page]);

  const now = Date.now(), open = (booking: MyEnrollment) => (booking.status === 'confirmed' || booking.status === 'pending_payment') && Date.parse(booking.scheduledAt) > now - 3 * 3600_000;
  // What is still ahead comes first, the nearest on top; what is over or cancelled follows, the latest on top.
  const ahead = bookings.filter(open).sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt));
  const behind = bookings.filter(booking => !open(booking)).sort((a, b) => Date.parse(b.scheduledAt) - Date.parse(a.scheduledAt));
  const locale = lang === 'en' ? 'en-US' : 'ko-KR';
  const part = (at: string, options: Intl.DateTimeFormatOptions) => { try { return new Intl.DateTimeFormat(locale, { timeZone: zone, ...options }).format(new Date(at)); } catch { return ''; } };
  const dayKey = (at: number | string) => part(new Date(at).toISOString(), { year: 'numeric', month: '2-digit', day: '2-digit' });
  const near = (at: string) => dayKey(at) === dayKey(now) ? t('Today', '오늘') : dayKey(at) === dayKey(now + 86400_000) ? t('Tomorrow', '내일') : '';

  return (
    <UiCopy><PageContent loading={loading}>
    <div className="min-h-screen bg-background pb-32 font-body-md text-on-background">
      <div data-page-head="" className="mx-auto flex w-full max-w-3xl items-center gap-3 px-container-margin pt-stack-md">
        <Link href="/student/home" className="flex h-10 w-10 items-center justify-center rounded-lg transition-colors hover:bg-surface-container" aria-label="뒤로가기">
          <span className="material-symbols-outlined text-on-surface">arrow_back</span>
        </Link>
        <h1 className="font-headline-lg-mobile text-headline-lg-mobile font-bold text-primary">내 수업</h1>
      </div>

      <main className="mx-auto w-full max-w-3xl px-container-margin pt-stack-md">
        {isHydrated && !user && (
          <p className="py-16 text-center font-body-md text-on-surface-variant">로그인 후 예약 내역을 확인할 수 있습니다.</p>
        )}
        {user && loading && <p className="py-16 text-center font-body-md text-on-surface-variant">불러오는 중...</p>}
        {user && !loading && bookings.length === 0 && (
          <div className="flex flex-col items-center gap-4 py-16 text-center">
            <p className="font-body-md text-on-surface-variant">아직 예약한 수업이 없습니다.</p>
            <Link href="/student/search" className="rounded-lg bg-primary px-6 py-3 font-label-lg text-on-primary">
              쌤 찾아보기
            </Link>
          </div>
        )}

        {ahead.length > 0 && <section data-bookings-ahead="" aria-labelledby="bookings-ahead">
          <h2 id="bookings-ahead" className="mb-3 flex items-center gap-2 text-base font-bold text-on-surface">다가오는 수업<span className="rounded-full bg-primary-fixed px-2 py-0.5 text-xs font-bold text-primary">{ahead.length}</span></h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {ahead.map((booking) => {
              const status = STATUS_LABEL[booking.status] ?? { label: booking.status, className: 'bg-surface-container-high text-on-surface-variant' }, soon = near(booking.scheduledAt);
              return (
                <li key={booking.id} data-booking={booking.status} className="flex flex-col gap-3 rounded-2xl border border-surface-container-high bg-surface-container-lowest p-4 shadow-[0_4px_20px_rgba(0,0,0,0.04)]">
                  <div className="flex items-start gap-3">
                    {/* The day, large enough to find at a glance. */}
                    <div className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-primary-fixed py-2 text-primary" aria-hidden="true">
                      <span className="text-[11px] font-bold leading-none">{part(booking.scheduledAt, { month: 'short' })}</span>
                      <span className="mt-0.5 text-2xl font-extrabold leading-none tabular-nums">{part(booking.scheduledAt, { day: 'numeric' }).replace(/[^0-9]/g, '')}</span>
                      <span className="mt-1 text-[11px] font-semibold leading-none">{part(booking.scheduledAt, { weekday: 'short' })}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${status.className}`}>{status.label}</span>
                        {soon && <span className="rounded-full bg-error-container/30 px-2.5 py-0.5 text-xs font-bold text-error">{soon}</span>}
                      </div>
                      <p translate="no" className="mt-1.5 line-clamp-2 text-base font-bold leading-snug text-on-surface">{booking.sessionTitle}</p>
                      <p className="mt-0.5 truncate text-sm text-on-surface-variant">{booking.teacherName}쌤</p>
                      <p className="mt-0.5 text-sm font-medium text-primary">{formatLessonTime(booking.scheduledAt, zone)}</p>
                    </div>
                  </div>
                  <div className="mt-auto flex gap-2">
                    <LessonRoomLink booking={booking} className="inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl bg-primary px-3 text-sm font-bold text-on-primary" />
                    <Link className="inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl border border-outline-variant px-3 text-sm font-semibold text-primary" href={`/student/bookings/${booking.id}`}>예약 상세</Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>}

        {behind.length > 0 && <section data-bookings-behind="" aria-labelledby="bookings-behind" className={ahead.length ? 'mt-8' : ''}>
          <h2 id="bookings-behind" className="mb-2 text-base font-bold text-on-surface">지난 수업 · 취소</h2>
          <ul className="divide-y divide-surface-container-high overflow-hidden rounded-2xl border border-surface-container-high bg-surface-container-lowest">
            {behind.map((booking) => {
              const status = STATUS_LABEL[booking.status] ?? { label: booking.status, className: 'bg-surface-container-high text-on-surface-variant' };
              return (
                <li key={booking.id} data-booking={booking.status}>
                  <Link href={`/student/bookings/${booking.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-container-low">
                    <span className="min-w-0 flex-1">
                      <span translate="no" className="block truncate text-sm font-semibold text-on-surface">{booking.sessionTitle}</span>
                      <span className="block truncate text-xs text-on-surface-variant">{booking.teacherName}쌤 · {part(booking.scheduledAt, { year: 'numeric', month: 'short', day: 'numeric' })}</span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${status.className}`}>{status.label}</span>
                    <span className="material-symbols-outlined shrink-0 text-[20px] text-on-surface-variant" aria-hidden="true">chevron_right</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>}
      {user && <ListPager page={page} count={bookings.length} loading={loading} onPage={setPage} />}
      </main>
    </div>
    </PageContent></UiCopy>
  );
}
