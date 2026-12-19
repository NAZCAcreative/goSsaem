'use client';
import { formatKrw, Price } from '@/lib/money';
import { DEFAULT_TIME_ZONE, formatLessonTime } from '@/lib/time';
import { useTimeZone } from '@/lib/use-time-zone';
import { useUiLanguage } from '@/lib/i18n/language';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { PageLoading } from '@/components/shared/PageLoading';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { confirmPayment, getEnrollmentDetail, type EnrollmentDetail } from '@/lib/queries/bookings';
import { computeDiscount, listMyCoupons, type MyCouponRow } from '@/lib/queries/coupons';
import { addWishlist, listWishlistedTeacherIds, removeWishlist } from '@/lib/queries/teachers';
import { useAuthStore } from '@/stores/auth-store';
import { showToast } from '@/components/shared/Toast';
import { startPaidCheckout } from '@/lib/payment-client';
import { LessonRoomLink } from '@/components/campus/LessonRoomLink';

function formatScheduledAt(iso: string, locale: string) {
  const date = new Date(iso);
  return date.toLocaleString(locale, { month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit' });
}

function PaymentContent() {
  const { lang } = useUiLanguage();
  const zone = useTimeZone(true);
  const router = useRouter();
  const searchParams = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const enrollmentId = searchParams.get('enrollment');

  const [enrollment, setEnrollment] = useState<EnrollmentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [favorite, setFavorite] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [coupons, setCoupons] = useState<MyCouponRow[]>([]);
  const [selectedCouponId, setSelectedCouponId] = useState('');
  const [paidEnabled, setPaidEnabled] = useState(false);
  const [mockAvailable, setMockAvailable] = useState(false);
  const [paidMode, setPaidMode] = useState<'test' | 'live'>('live');
  useEffect(() => { let active = true; void fetch('/api/payments/config', { cache: 'no-store' }).then(response => response.json()).then(result => { if (active) { setPaidEnabled(result.enabled === true); setMockAvailable(result.mockAvailable === true); setPaidMode(result.mode === 'test' ? 'test' : 'live'); } }).catch(() => {}); return () => { active = false; }; }, []);

  useEffect(() => {
    if (!isHydrated) return;
    if (!enrollmentId || !user) {
      setLoading(false);
      return;
    }
    let cancelled = false;

    // Only the booking itself is required; favourites and coupons fall back to empty.
    Promise.all([getEnrollmentDetail(enrollmentId), listWishlistedTeacherIds(user.id).catch(() => new Set<string>()), listMyCoupons(user.id).catch(() => [] as MyCouponRow[])])
      .then(([detail, wishlisted, myCoupons]) => {
        if (cancelled) return;
        // A booking that is no longer waiting for payment belongs on its detail page.
        if (detail && detail.status !== 'pending_payment') { router.replace(`/student/bookings/${detail.id}`); return; }
        setEnrollment(detail);
        if (detail) setFavorite(wishlisted.has(detail.teacherId));
        setCoupons(myCoupons);
      })
      .catch(() => {
        if (!cancelled) showToast('예약 정보를 불러오지 못했습니다');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [enrollmentId, user, isHydrated, router]);

  const chosenCoupon = coupons.find((coupon) => coupon.userCouponId === selectedCouponId) ?? null;
  const discount = enrollment && chosenCoupon ? computeDiscount(chosenCoupon, enrollment.price) : 0;
  // A coupon that takes nothing off must not be spent.
  const selectedCoupon = discount > 0 ? chosenCoupon : null;
  const totalDue = enrollment ? Math.max(enrollment.price - discount, 0) : 0;

  const toggleFavorite = async () => {
    if (!user || !enrollment) return;
    const next = !favorite;
    setFavorite(next);
    try {
      if (next) await addWishlist(user.id, enrollment.teacherId);
      else await removeWishlist(user.id, enrollment.teacherId);
    } catch {
      showToast('찜하기 처리에 실패했습니다');
      setFavorite(!next);
    }
  };

  const handlePay = async () => {
    if (!user || !enrollment || submitting || (totalDue > 0 && !paidEnabled && !mockAvailable)) return;
    setSubmitting(true);
    try {
      if (totalDue > 0 && !paidEnabled && mockAvailable) {
        const response = await fetch('/api/payments/mock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enrollmentId: enrollment.id, couponId: selectedCoupon?.userCouponId || null }) });
        const result = await response.json();
        if (!response.ok || result.status !== 'paid') throw new Error(result.error || '모의 결제에 실패했습니다. 예약 상태를 확인해주세요.');
        router.push(`/student/confirmation?enrollment=${enrollment.id}`);
        return;
      }
      if (totalDue > 0) { await startPaidCheckout(enrollment.id, user.id, selectedCoupon?.userCouponId); return; }
      await confirmPayment({
        enrollmentId: enrollment.id,
        studentId: user.id,
        amount: totalDue,
        method: 'card',
        userCouponId: selectedCoupon?.userCouponId,
      });
      router.push(`/student/confirmation?enrollment=${enrollment.id}`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : '예약 확정에 실패했습니다. 다시 시도해주세요');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <PageLoading />;

  if (!enrollment) {
    return (
      <UiCopy><div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-container-margin text-center">
        <p className="font-headline-md text-headline-md text-on-surface">결제할 예약 정보를 찾을 수 없습니다</p>
        <Link href="/student/search" className="rounded-lg bg-primary px-6 py-3 font-label-lg text-on-primary">
          쌤 검색으로 돌아가기
        </Link>
      </div></UiCopy>
    );
  }

  return (
    <UiCopy><div className="min-h-screen bg-background font-body-md text-on-surface">
      <div className="flex min-h-14 w-full items-center justify-between bg-surface px-container-margin">
        <Link
          href={`/student/booking/confirm?teacher=${enrollment.teacherId}${enrollment.teacherLessonId ? `&lesson=${enrollment.teacherLessonId}` : ''}`}
          className="flex h-10 w-10 items-center justify-center transition-all duration-100 active:scale-[0.98]"
          aria-label="뒤로"
        >
          <span className="material-symbols-outlined text-primary">arrow_back_ios</span>
        </Link>
        <button
          type="button"
          onClick={() => void toggleFavorite()}
          aria-pressed={favorite}
          className="flex h-10 w-10 items-center justify-center transition-all duration-100 active:scale-[0.98]"
          aria-label="찜하기"
        >
          <span className="material-symbols-outlined text-primary" style={favorite ? { fontVariationSettings: "'FILL' 1" } : undefined}>
            favorite
          </span>
        </button>
      </div>

      <main className="mx-auto max-w-lg px-container-margin pb-48 pt-stack-lg">
        <p role="status" className="mb-5 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">{totalDue > 0 && !paidEnabled && mockAvailable ? '테스트 임시 결제입니다. 결제 연동 전이라 카드 없이 예약을 확정합니다. 실제 청구나 정산은 없습니다.' : totalDue > 0 ? paidMode === 'test' ? paidEnabled ? '테스트 결제입니다. 실제 금액은 청구되지 않으며, 완료하면 테스트 예약이 확정됩니다. 테스트 금액은 정산·출금에 포함되지 않습니다.' : '테스트 결제를 준비 중입니다. 현재 실제 금액은 청구되지 않습니다.' : paidEnabled ? '결제창에서 결제를 완료한 뒤 예약 확정 상태를 확인해주세요.' : '유료 결제는 준비 중입니다. 현재 금액이 청구되거나 예약이 확정되지 않습니다.' : '무료 예약은 금액과 쿠폰을 확인한 뒤 확정됩니다.'} 예약 대기 좌석은 15분간 유지됩니다. {paidMode !== 'test' && <Link href="/account" className="underline">정책 동의·계정 설정</Link>}</p>
        <section className="soft-card-shadow mb-stack-lg flex items-center gap-4 rounded-xl bg-surface-container-lowest p-4">
          <div translate="no" className="flex h-20 w-20 items-center justify-center rounded-lg bg-primary/10 font-headline-lg text-headline-lg text-primary">
            {enrollment.teacherName.slice(0, 1)}
          </div>
          <div className="flex-1">
            <div className="flex items-start justify-between">
              <h2 translate="no" className="font-headline-md text-headline-md">{lang === 'ko' ? `${enrollment.teacherName}쌤` : enrollment.teacherName}</h2>
            </div>
            {enrollment.teacherHeadline && <p className="mt-1 font-body-md text-on-surface-variant">{enrollment.teacherHeadline}</p>}
            <div className="mt-2 flex items-center gap-2 font-label-sm text-label-sm text-primary">
              <span className="material-symbols-outlined text-sm">calendar_today</span>
              <span>{formatLessonTime(enrollment.scheduledAt, DEFAULT_TIME_ZONE, lang)}{zone !== DEFAULT_TIME_ZONE && <small className="block text-xs text-on-surface-variant">내 시간대: {formatLessonTime(enrollment.scheduledAt, zone, lang)}</small>}</span>
            </div>
          </div>
        </section>

        <LessonRoomLink booking={enrollment} className="mb-5 inline-flex min-h-11 items-center rounded-lg border border-primary px-4 font-semibold text-primary" />
        {totalDue > 0 && paidEnabled && <p className="mb-5 text-sm">결제 수단은 실제 결제창에서 선택합니다. <Link href="/policies/refunds" className="text-primary underline">취소·환불 안내</Link></p>}

        {enrollment.price > 0 && <section className="mb-stack-lg">
          <h3 className="mb-stack-md font-headline-md text-headline-md">쿠폰 사용</h3>
          {coupons.length === 0 ? (
            <button
              type="button"
              onClick={() => showToast('사용 가능한 쿠폰이 없습니다')}
              className="flex w-full items-center justify-between rounded-xl border border-outline-variant bg-surface-container-lowest p-4 text-outline transition-colors active:bg-surface-container-low"
            >
              <span className="font-body-md text-body-md">쿠폰 선택</span>
              <span className="material-symbols-outlined">chevron_right</span>
            </button>
          ) : (
            <select
              value={selectedCouponId}
              onChange={(event) => setSelectedCouponId(event.target.value)}
              className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-4 font-body-md text-on-surface transition-colors focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">쿠폰 미사용</option>
              {coupons.map((coupon) => (
                <option key={coupon.userCouponId} value={coupon.userCouponId}>
                  {coupon.title} ({coupon.discountType === 'fixed' ? `₩${coupon.discountValue.toLocaleString()}` : `${coupon.discountValue}%`} 할인)
                </option>
              ))}
            </select>
          )}
          {chosenCoupon && discount === 0 && <p role="status" className="mt-2 text-sm text-on-surface-variant">이 수업에는 선택한 쿠폰을 적용할 수 없어 사용되지 않습니다.</p>}
        </section>}

        <section className="mb-stack-lg rounded-xl bg-surface-container-low p-5">
          <h3 className="mb-4 font-headline-md text-headline-md">결제 금액</h3>
          <div className="space-y-3">
            <div className="flex justify-between font-body-md text-body-md text-on-surface-variant">
              <span>수업 금액</span>
              <span><Price krw={enrollment.price} free="무료" /></span>
            </div>
            <div className="flex justify-between font-body-md text-body-md text-on-surface-variant">
              <span>할인 금액</span>
              <span className="text-secondary">- <Price krw={discount} /></span>
            </div>
            <div className="my-2 h-px bg-outline-variant" />
            <div className="mt-2 flex items-center justify-between">
              <span className="font-headline-md text-headline-md">총 결제 금액</span>
              <span className="font-display-lg text-display-lg text-primary"><Price krw={totalDue} free="무료" /></span>
            </div>
            {totalDue > 0 && <p className="mt-1 text-right text-sm text-on-surface-variant" data-charged-krw="">결제는 원화로 진행돼요 · <b translate="no">{formatKrw(totalDue)}</b></p>}
          </div>
        </section>
      </main>

      <footer className="fixed bottom-20 left-0 z-50 w-full border-t border-outline-variant bg-surface px-container-margin py-3">
        <div className="mx-auto max-w-lg">
          <button
            type="button"
            onClick={() => void handlePay()}
            disabled={submitting || (totalDue > 0 && !paidEnabled && !mockAvailable)}
            className="block w-full rounded-lg bg-primary py-3 text-center font-label-lg text-label-lg text-on-primary shadow-sm transition-opacity hover:opacity-90 active:scale-[0.98] disabled:opacity-60"
          >
            {submitting ? '처리 중...' : totalDue > 0 && !paidEnabled && mockAvailable ? '테스트 결제로 예약 확정' : totalDue > 0 ? paidMode === 'test' ? paidEnabled ? '테스트 결제창으로 이동' : '테스트 결제 준비 중' : paidEnabled ? '결제창으로 이동' : '유료 결제 준비 중' : '무료 예약 확정하기'}
          </button>
        </div>
      </footer>
    </div></UiCopy>
  );
}

export default function PaymentPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PaymentContent />
    </Suspense>
  );
}
