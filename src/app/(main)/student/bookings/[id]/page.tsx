"use client";
import { UiCopy } from '@/lib/i18n/UiCopy';

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ServicePage,
  actionClass,
  fieldClass,
  ghostClass,
  rowClass,
  rowListClass,
} from "@/components/shared/ServicePage";
import {
  getEnrollmentDetail,
  type EnrollmentDetail,
} from "@/lib/queries/bookings";
import {
  listBookingRequests,
  requestBookingAction,
  type BookingRequest,
} from "@/lib/queries/launch";
import { formatLessonTime, DEFAULT_TIME_ZONE } from "@/lib/time";
import { useAuthStore } from "@/stores/auth-store";
import { getOrCreateRoom } from "@/lib/queries/chat";
import { CalendarDownload } from '@/components/features/CalendarDownload';
import { LessonFeedback } from '@/components/features/LessonFeedback';
import { RescheduleChoices } from '@/components/features/RescheduleChoices';
import { LessonRoomLink } from '@/components/campus/LessonRoomLink';

const statuses: Record<string, string> = {
  pending_payment: "결제 대기",
  confirmed: "예약 확정",
  completed: "수업 완료",
  cancelled: "취소",
  no_show: "결석",
};
const statusTone: Record<string, string> = {
  pending_payment: 'bg-secondary-fixed text-secondary',
  confirmed: 'bg-primary-fixed text-primary',
  completed: 'bg-surface-container-high text-on-surface-variant',
  cancelled: 'bg-error-container/20 text-error',
  no_show: 'bg-error-container/20 text-error',
};
const requestStatuses: Record<string, string> = {
  requested: "접수",
  processing: "처리 중",
  resolved: "처리 완료",
  rejected: "반려",
};
const kinds: Record<string, string> = {
  cancel: "취소 요청",
  reschedule: "일정 변경 요청",
  dispute: "수업 문제 접수",
};
export default function Page() {
  const params = useParams<{ id: string }>();
  const user = useAuthStore((state) => state.user);
  const [booking, setBooking] = useState<EnrollmentDetail | null>(null);
  const [requests, setRequests] = useState<BookingRequest[]>([]);
  const [requestsFailed, setRequestsFailed] = useState(false);
  const [openingChat, setOpeningChat] = useState(false);
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reason, setReason] = useState("");
  const [kind, setKind] = useState("cancel");
  // Cancelling and moving are for a booking that is still ahead; a past or cancelled one can only report a problem.
  const changeable = !!booking && ["pending_payment", "confirmed"].includes(booking.status) && Date.parse(booking.scheduledAt) > Date.now();
  useEffect(() => { if (booking && !changeable) setKind("dispute"); }, [booking, changeable]);
  const [desiredStart, setDesiredStart] = useState('');
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [zone, setZone] = useState(DEFAULT_TIME_ZONE);
  useEffect(() => {
    try {
      setZone(localStorage.getItem("gossaem-timezone") || DEFAULT_TIME_ZONE);
    } catch {}
  }, []);
  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoading(true);
    setError("");
    void Promise.all([
      getEnrollmentDetail(params.id),
      // The booking itself still opens when the request history cannot be read.
      listBookingRequests(params.id).then(
        (history) => ({ history, failed: false }),
        () => ({ history: [] as BookingRequest[], failed: true }),
      ),
    ])
      .then(([detail, { history, failed }]) => {
        if (active) {
          setBooking(detail);
          setRequests(history);
          setRequestsFailed(failed);
          if (!detail) setError("예약을 찾을 수 없습니다.");
        }
      })
      .catch(() => {
        if (active) setError("예약을 불러오지 못했습니다. 다시 시도해주세요.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params.id, user, refresh]);
  const messageTeacher = async () => {
    if (!booking || !user || openingChat) return;
    setOpeningChat(true);
    try {
      router.push(`/student/chat/${await getOrCreateRoom(booking.teacherId, user.id)}`);
    } catch {
      setOpeningChat(false);
      setError("채팅방을 열지 못했습니다. 잠시 후 다시 시도해주세요.");
    }
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const requestReason = kind === 'reschedule' && desiredStart ? `${reason}\n희망 일정: ${formatLessonTime(desiredStart)} (${desiredStart})` : reason;
      if (requestReason.length > 2000) throw new Error('희망 일정을 포함해 사유를 2,000자 이내로 입력해주세요.');
      await requestBookingAction(params.id, kind, requestReason);
      setReason("");
      setMessage("요청이 접수되었습니다. 아래 처리 내역을 확인해주세요.");
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "요청에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <UiCopy><ServicePage title="예약 상세" description={`예약 번호 ${params.id.slice(0, 8).toUpperCase()}`} back={{ href: '/student/bookings', label: '내 수업' }}>
      {loading && <p role="status">예약을 불러오는 중...</p>}
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
      {booking && (
        <div className="mx-auto grid w-full max-w-2xl gap-5" data-booking-detail={booking.status}>
          {/* What was booked, and the one thing to do with it now. */}
          <section className="rounded-2xl border border-outline-variant/30 bg-surface p-5 shadow-[0_4px_20px_rgba(0,0,0,0.04)]">
            <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${statusTone[booking.status] ?? 'bg-surface-container-high text-on-surface-variant'}`}>{statuses[booking.status] || booking.status}</span>
            <h2 translate="no" className="mt-2 text-xl font-bold leading-snug">{booking.sessionTitle}</h2>
            <p className="mt-1 text-on-surface-variant">{`${booking.teacherName} 쌤`}</p>
            <dl className="mt-4 grid gap-px overflow-hidden rounded-xl bg-outline-variant/30 text-sm">
              <div className="flex items-start gap-3 bg-surface-container-low px-4 py-3"><dt className="w-14 shrink-0 text-on-surface-variant">일시</dt>
                <dd className="min-w-0 font-semibold">{formatLessonTime(booking.scheduledAt, zone)}
                  {zone !== DEFAULT_TIME_ZONE && <span className="mt-1 block font-normal text-on-surface-variant">한국 시간: {formatLessonTime(booking.scheduledAt)}</span>}</dd></div>
              <div className="flex items-start gap-3 bg-surface-container-low px-4 py-3"><dt className="w-14 shrink-0 text-on-surface-variant">시간</dt><dd className="font-semibold">{booking.durationMinutes}분</dd></div>
              <div className="flex items-start gap-3 bg-surface-container-low px-4 py-3"><dt className="w-14 shrink-0 text-on-surface-variant">금액</dt><dd className="font-semibold">{booking.price.toLocaleString()} {booking.currency}</dd></div>
            </dl>
            {booking.sessionStatus === 'cancelled' && <p role="status" data-booking-teacher-cancelled="" className="mt-4 flex items-start gap-2 rounded-xl bg-error-container/30 p-3 text-sm leading-6"><span translate="no" aria-hidden="true" className="material-symbols-outlined text-[20px] text-error">event_busy</span><span>선생님 사정으로 취소된 수업입니다.{booking.refundPending ? ' 결제하신 금액은 운영팀이 확인한 뒤 전액 환불해 드립니다.' : ''} 자세한 사유는 알림에서 볼 수 있습니다.</span></p>}
            <div className="mt-4 flex flex-wrap gap-2 empty:hidden [&>*]:flex-1">
              <LessonRoomLink booking={booking} className={actionClass + ' whitespace-nowrap'} />
              {booking.status === "pending_payment" && <Link className={actionClass + ' whitespace-nowrap'} href={`/student/payment?enrollment=${booking.id}`}>결제·예약 확정</Link>}
              {["confirmed", "completed", "no_show"].includes(booking.status) && <Link className={ghostClass + ' whitespace-nowrap'} href={`/sessions/${booking.sessionId}`}>수업 대기실</Link>}
            </div>
            {booking.status === 'confirmed' && <div className="mt-3"><CalendarDownload id={booking.id} title={booking.sessionTitle} start={booking.scheduledAt} minutes={booking.durationMinutes} /></div>}
          </section>

          <nav aria-label="이 예약과 관련된 곳" className={rowListClass}>
            <Link className={rowClass} href={`/teachers/${booking.teacherId}`}><span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">person</span>쌤 정보<span className="material-symbols-outlined ml-auto text-[20px] text-on-surface-variant" aria-hidden="true">chevron_right</span></Link>
            <button type="button" disabled={openingChat} className={rowClass} onClick={() => void messageTeacher()}><span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">chat</span>{openingChat ? "채팅방을 여는 중..." : "쌤에게 메시지 보내기"}<span className="material-symbols-outlined ml-auto text-[20px] text-on-surface-variant" aria-hidden="true">chevron_right</span></button>
            <Link className={rowClass} href="/student/payment-history"><span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">receipt_long</span>결제·환불 내역<span className="material-symbols-outlined ml-auto text-[20px] text-on-surface-variant" aria-hidden="true">chevron_right</span></Link>
            {booking.status === "completed" && <Link className={rowClass} href={`/student/reviews?session=${booking.sessionId}`}><span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">rate_review</span>수업 후기 작성<span className="material-symbols-outlined ml-auto text-[20px] text-on-surface-variant" aria-hidden="true">chevron_right</span></Link>}
            {booking.status === 'completed' && <Link className={rowClass} href={`/teachers/${booking.teacherId}`}><span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">event_repeat</span>같은 쌤 수업 다시 예약<span className="material-symbols-outlined ml-auto text-[20px] text-on-surface-variant" aria-hidden="true">chevron_right</span></Link>}
          </nav>
          {booking.status === 'completed' && <LessonFeedback enrollmentId={booking.id} />}

          {/* Asking for a change is rare: it waits folded until it is wanted, and opens by itself once something was asked. */}
          <details className="group rounded-xl border border-outline-variant/30 bg-surface" open={requests.length > 0 || requestsFailed || undefined} data-booking-requests="">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 font-semibold [&::-webkit-details-marker]:hidden">
              <span className="material-symbols-outlined text-[22px] text-primary" aria-hidden="true">support_agent</span>취소·변경·수업 문제
              {requests.length > 0 && <span className="rounded-full bg-primary-fixed px-2 py-0.5 text-xs font-bold text-primary">{requests.length}</span>}
              <span className="material-symbols-outlined ml-auto text-[20px] text-on-surface-variant transition-transform group-open:rotate-180" aria-hidden="true">expand_more</span>
            </summary>
            <form onSubmit={submit} className="space-y-4 border-t border-outline-variant/30 p-4">
              <p className="text-on-surface-variant">
                결제 전 취소 외에는 요청 접수 후 확인을 거쳐 처리됩니다. 확인
                전까지 기존 예약이 유지됩니다. 카드 번호나 비밀번호를 입력하지
                마세요.
              </p>
              <label className="block font-semibold">
                요청 종류
                <select
                  className={fieldClass}
                  value={kind}
                  onChange={(event) => setKind(event.target.value)}
                >
                  {Object.entries(kinds).filter(([value]) => changeable || value === "dispute").map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              {!changeable && <p role="status" data-booking-fixed="" className="rounded-lg bg-surface-container-low px-3 py-2 text-on-surface-variant">지난 수업이나 취소된 예약은 여기서 취소·변경할 수 없어요. 수업 문제만 접수할 수 있고, 그 밖의 일은 고객센터로 문의해 주세요.</p>}
              {kind === 'reschedule' && booking.teacherLessonId && <RescheduleChoices lessonId={booking.teacherLessonId} value={desiredStart} onChange={setDesiredStart} />}
              <label className="block font-semibold">
                사유·희망 일정
                <textarea
                  required
                  minLength={10}
                  maxLength={2000}
                  rows={4}
                  className={fieldClass}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
                {reason.trim().length < 10 && <span className="mt-1 block text-xs font-normal text-on-surface-variant" data-booking-reason-hint=""><span>사유를 10자 이상 적어 주세요</span> ({reason.trim().length}/10)</span>}
              </label>
              <button
                disabled={busy || reason.trim().length < 10}
                className={actionClass}
              >
                {busy ? "접수 중..." : "요청 접수"}
              </button>
              {message && (
                <p role="status" className="text-primary">
                  {message}
                </p>
              )}
            </form>
            <div className="space-y-3 border-t border-outline-variant/30 p-4">
              <h3 className="font-bold">처리 내역</h3>
            {requestsFailed && (
                <p className="text-on-surface-variant">처리 내역을 불러오지 못했습니다. 잠시 후 다시 확인해주세요.</p>
              )}
              {!requestsFailed && requests.length === 0 && (
                <p className="text-on-surface-variant">접수한 요청이 없습니다.</p>
              )}
              {requests.map((request) => (
                <article
                  className="rounded-xl border border-outline-variant/30 p-5"
                  key={request.id}
                >
                  <p className="font-semibold">
                    {kinds[request.kind]} · {requestStatuses[request.status]}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap break-words">
                    {request.reason}
                  </p>
                  {request.response && (
                    <p className="mt-3 whitespace-pre-wrap text-primary">
                      운영자 답변: {request.response}
                    </p>
                  )}
                </article>
              ))}
            </div>
          </details>
        </div>
      )}
    </ServicePage></UiCopy>
  );
}
