"use client";
import { useUiLanguage } from '@/lib/i18n/language';
import { UiCopy } from '@/lib/i18n/UiCopy';
import Link from "next/link";
import { useEffect, useState } from "react";
import { actionClass, fieldClass } from "@/components/shared/ServicePage";
import { createClient } from "@/lib/supabase/client";
import { RestrictionForm } from "@/components/features/admin/RestrictionForm";
import { RuntimeHealth } from "@/components/features/admin/RuntimeHealth";
import { GateSeasonForm } from "@/components/features/admin/GateSeasonForm";
import { PlatformSettingsForm } from "@/components/features/admin/PlatformSettingsForm";
import { UsdRateSetting } from "@/components/features/admin/UsdRateSetting";
import { CallRelaySetting } from "@/components/features/admin/CallRelaySetting";
import { AvatarBuildsForm } from "@/components/features/admin/AvatarBuildsForm";
import { LessonCapacitySetting } from "@/components/features/admin/LessonCapacitySetting";
import { OneOnOneSetting } from "@/components/features/admin/OneOnOneSetting";
import { SitePlacesSetting } from "@/components/features/admin/SitePlacesSetting";
type RequestRow = {
  kind?: string;
  id: string;
  name: string;
  reason: string;
  status: string;
  response: string | null;
  enrollment_id?: string;
};
type Payout = {
  id: string;
  name: string;
  amount: number;
  status: string;
  payout_reference: string | null;
};
type Order = {
  id: string;
  name: string;
  amount: number;
  currency: string;
  status: string;
  enrollment_id: string;
};
type Operations = {
  bookings: RequestRow[];
  closures: RequestRow[];
  withdrawals: Payout[];
};
type Payments = {
  orders: Order[];
  mailPending: number;
  mailFailed: number;
  paymentReview: number;
  demoTeachers: number;
};
const statuses: Record<string, string> = {
  requested: "접수",
  processing: "처리 중",
  resolved: "처리 완료",
  rejected: "반려",
  completed: "지급 완료",
  prepared: "결제 대기",
  confirming: "승인 확인 중",
  paid: "결제 완료",
  refund_pending: "환불 처리 중",
  refunded: "환불 완료",
  needs_review: "대사 필요",
  expired: "만료",
};
type Tab = "status" | "requests" | "payouts" | "members";
const TABS: [Tab, string][] = [["status", "현황"], ["requests", "요청·환불"], ["payouts", "출금 지급"], ["members", "회원 조치"]];
/** One block of the page: the same frame for every section, so the page reads as a set of cards and not a run of text. */
const card = "space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5";
const chip = "inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const empty = "rounded-xl bg-slate-50 p-4 text-sm text-slate-500";

type SettingsGroup = "money" | "video" | "lessons" | "campus";
const SETTINGS_GROUPS: { key: SettingsGroup; icon: string; title: string; detail: string }[] = [
  { key: "money", icon: "payments", title: "결제·정산", detail: "수수료, 환불 규칙, 가격 표시 환율" },
  { key: "video", icon: "videocam", title: "화상 수업", detail: "화상 연결 방식 (직접·중계)" },
  { key: "lessons", icon: "groups", title: "수업 유형·인원", detail: "1:1 수업 허용, 그룹 수업 인원" },
  { key: "campus", icon: "park", title: "캠퍼스 꾸미기", detail: "교문 계절, 아바타 체형" },
];
/**
 * The site's own settings, sorted by what they are about: money, video lessons, lesson size, and how the campus
 * looks. One group is open at a time, chosen from the tiles on top, each setting in a card of its own under it.
 */
export function SiteSettingsPanel() {
  const [group, setGroup] = useState<SettingsGroup>("money");
  const current = SETTINGS_GROUPS.find((one) => one.key === group)!;
  return (
    <UiCopy><div className="space-y-5" data-site-settings="">
      <div role="tablist" aria-label="설정 분류" className="grid gap-2 rounded-2xl border border-slate-200 bg-slate-100 p-2 sm:grid-cols-2 xl:grid-cols-4">
        {SETTINGS_GROUPS.map((one) => {
          const on = one.key === group;
          return (
            <button key={one.key} type="button" role="tab" aria-selected={on} onClick={() => setGroup(one.key)} data-settings-group={one.key}
              className={"flex min-h-16 items-center gap-3 rounded-xl border-2 px-4 py-3 text-left transition-all " + (on ? "border-primary bg-primary text-white shadow-md" : "border-slate-200 bg-white text-slate-700 hover:border-primary/60 hover:bg-primary/5")}>
              <span className={"material-symbols-outlined flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xl " + (on ? "bg-white/20" : "bg-slate-100 text-primary")} aria-hidden="true">{one.icon}</span>
              <span className="min-w-0"><span className="block text-base font-bold">{one.title}</span><span className={"block text-xs " + (on ? "text-white/85" : "text-slate-500")}>{one.detail}</span></span>
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <span className="material-symbols-outlined text-primary" aria-hidden="true">{current.icon}</span>
        <h3 className="text-lg font-bold">{current.title}</h3>
        <span className="text-sm text-slate-500">{current.detail}</span>
      </div>
      {group === "money" && <>
        <div className={card}><PlatformSettingsForm /></div>
        <div className={card}><UsdRateSetting /></div>
      </>}
      {group === "video" && <div className={card}><CallRelaySetting /></div>}
      {group === "lessons" && <>
        <div className={card}><OneOnOneSetting /></div>
        <div className={card}><LessonCapacitySetting /></div>
      </>}
      {group === "campus" && <>
        <div className={card}><SitePlacesSetting /></div>
        <div className={card}><GateSeasonForm /></div>
        <div className={card}><AvatarBuildsForm /></div>
      </>}
    </div></UiCopy>
  );
}

/**
 * Booking and withdrawal requests, refunds, payouts, and actions on members. A section of the
 * administrators' console (the same menu and frame as every other section), split into tabs.
 */
export function OperationsPanel() {
  const { t } = useUiLanguage();
  const [operations, setOperations] = useState<Operations | null>(null);
  const [payments, setPayments] = useState<Payments | null>(null);
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true);
    void Promise.all([
      createClient().rpc("admin_operations", { p_page: page }),
      createClient().rpc("admin_checkout_orders", { p_page: page }),
    ])
      .then(([a, b]) => {
        if (!active) return;
        if (a.error || b.error) throw new Error();
        setOperations(a.data as unknown as Operations);
        setPayments(b.data as unknown as Payments);
      })
      .catch(() => {
        if (active)
          setError(
            "운영 내역을 불러오지 못했습니다. 권한과 배포 상태를 확인해주세요.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, refresh]);
  const [tab, setTab] = useState<Tab>("status");
  const counts: Record<Tab, number> = {
    status: 0,
    requests: (operations?.bookings.length ?? 0) + (operations?.closures.length ?? 0),
    payouts: operations?.withdrawals.length ?? 0,
    members: 0,
  };
  const run = async (task: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await task();
      setMessage("처리 결과가 저장되었습니다.");
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "처리에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <UiCopy><div className="space-y-5" data-operations="">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
        <p className="text-sm text-amber-900">금융 처리는 실제 결제·은행 결과를 확인한 뒤 기록하세요. 환불·지급에는 2단계 인증이 필요합니다.</p>
        <div className="flex gap-2">
          <Link className={chip} href="/account/security">2단계 인증 확인</Link>
          <button type="button" className={chip} disabled={busy} onClick={() => setRefresh((value) => value + 1)}>새로고침</button>
        </div>
      </div>
      <div role="tablist" aria-label="운영 메뉴" className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5" data-ops-tabs="">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} data-ops-tab={key}
            className={"flex min-h-11 shrink-0 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-sm font-bold transition-colors " + (tab === key ? "bg-primary text-white" : "text-slate-600 hover:bg-slate-50")}>
            {label}
            {counts[key] > 0 && <span className={"rounded-full px-2 py-0.5 text-xs " + (tab === key ? "bg-white/25" : "bg-error/10 text-error")}>{counts[key]}</span>}
          </button>
        ))}
      </div>
      {loading && <p role="status" className="text-sm text-slate-500">운영 내역을 불러오는 중...</p>}
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-primary">
          {message}
        </p>
      )}
      {tab === "status" && <>
      {payments && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-ops-summary="">
          {([["결제 대사 필요", payments.paymentReview, "건", true], ["메일 대기", payments.mailPending, "건", false], ["발송 중단", payments.mailFailed, "건", true], ["데모 쌤", payments.demoTeachers, "명", false]] as const).map(([name, value, unit, alarm]) => (
            <div key={name} className={"rounded-xl border p-4 " + (alarm && value > 0 ? "border-red-200 bg-red-50" : "border-slate-200 bg-white")}>
              <p className="text-sm text-slate-500">{name}</p>
              <p className={"text-2xl font-bold " + (alarm && value > 0 ? "text-error" : "")}>{value.toLocaleString()}<span className="ml-1 text-sm font-semibold">{unit}</span></p>
            </div>
          ))}
        </div>
      )}
      <RuntimeHealth />
      </>}
      {tab === "requests" && operations &&
        (["bookings", "closures"] as const).map((type) => (
          <section className={card} key={type}>
            <h2 className="text-xl font-bold">
              {type === "bookings" ? "예약·분쟁 요청" : "탈퇴 요청"}
            </h2>
            {operations[type].length === 0 && <p className={empty}>접수 내역이 없습니다.</p>}
            {operations[type].map((row) => (
              <RequestCard
                key={row.id}
                row={row}
                busy={busy}
                closure={type === "closures"}
                onSubmit={(status, response, start) =>
                  void run(async () => {
                    if (
                      status === "apply_cancel" ||
                      status === "apply_reschedule"
                    ) {
                      const { error } = await createClient().rpc(
                        "admin_resolve_booking",
                        {
                          p_request: row.id,
                          p_start: start || null,
                          p_response: response,
                        },
                      );
                      if (error)
                        throw new Error(
                          "예약 상태·금액·정원·가능 시간을 확인해주세요. 유료 취소는 환불 기능을 이용하세요.",
                        );
                      return;
                    }
                    const { error } = await createClient().rpc(
                      "admin_review_request",
                      {
                        p_id: row.id,
                        p_type: type === "bookings" ? "booking" : "closure",
                        p_status: status,
                        p_response: response,
                      },
                    );
                    if (error)
                      throw new Error("요청 처리 상태를 저장하지 못했습니다.");
                  })
                }
              />
            ))}
          </section>
        ))}
      {tab === "requests" && <section className={card}>
        <h2 className="text-xl font-bold">유료 주문·전액 환불</h2>
        <p className="text-sm text-on-surface-variant">
          정산 적립 전 주문만 여기서 전액 환불합니다. 정산 후 환불·부분 환불은
          대사와 정산 조정이 필요합니다.
        </p>
        {payments && payments.orders.length === 0 && <p className={empty}>주문 내역이 없습니다.</p>}
        {payments?.orders.map((order) => (
          <article
            className="space-y-3 rounded-xl border border-outline-variant/30 p-5"
            key={order.id}
          >
            <p className="font-bold">
              <span translate="no">{order.name}</span> · {order.amount.toLocaleString()} {order.currency} ·{" "}
              {statuses[order.status] || order.status}
            </p>
            <p className="break-all text-sm">
              주문 {order.id}
              <br />
              예약 {order.enrollment_id}
            </p>
            {["paid", "refund_pending"].includes(order.status) && (
              <ReasonForm
                busy={busy}
                label="전액 환불 실행"
                onSubmit={(reason) =>
                  void run(async () => {
                    const response = await fetch("/api/payments/refund", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ orderId: order.id, reason }),
                    });
                    const result = await response.json();
                    if (!response.ok || result.status !== "refunded")
                      throw new Error(
                        result.error || "환불 결과 대사가 필요합니다.",
                      );
                  })
                }
              />
            )}
          </article>
        ))}
      </section>}
      {tab === "payouts" && <section className={card}>
        <h2 className="text-xl font-bold">출금·실제 지급 기록</h2>
        {operations && operations.withdrawals.length === 0 && <p className={empty}>출금 요청이 없습니다.</p>}
        {operations?.withdrawals.map((row) => (
          <PayoutCard
            key={row.id}
            row={row}
            busy={busy}
            onSubmit={(status, reference, reason) =>
              void run(async () => {
                const { error } = await createClient().rpc(
                  "admin_record_payout",
                  {
                    p_id: row.id,
                    p_status: status,
                    p_reference: reference,
                    p_reason: reason,
                  },
                );
                if (error)
                  throw new Error(
                    "2단계 인증·이전 상태·송금 증빙을 확인해주세요.",
                  );
              })
            }
          />
        ))}
      </section>}
      {tab === "members" && <section className={card}>
        <h2 className="text-xl font-bold">데모·실제 쌤 구분</h2>
        <p>
          실제 신원·상품·사진을 확인한 뒤 변경하세요. 실제 쌤으로 바꿔도
          심사 승인이 별도로 필요합니다.
        </p>
        <DemoForm
          busy={busy}
          onSubmit={(teacher, demo, reason) =>
            void run(async () => {
              const { error } = await createClient().rpc("admin_mark_demo", {
                p_teacher: teacher,
                p_is_demo: demo,
                p_reason: reason,
              });
              if (error) throw new Error("데모 구분을 저장하지 못했습니다.");
            })
          }
        />
      </section>}
      {tab === "members" && <div className={card}><RestrictionForm /></div>}
      {(tab === "requests" || tab === "payouts") && <div className="flex items-center justify-center gap-4">
        <button
          className={chip}
          disabled={page === 1 || loading}
          onClick={() => setPage((value) => value - 1)}
        >
          이전
        </button>
        <span className="self-center text-sm font-semibold">{page}페이지</span>
        <button
          className={chip}
          disabled={
            loading ||
            (![...(operations?.bookings || []), ...(operations?.closures || [])]
              .length &&
              !operations?.withdrawals.length &&
              !payments?.orders.length)
          }
          onClick={() => setPage((value) => value + 1)}
        >
          다음
        </button>
      </div>}
    </div></UiCopy>
  );
}
function ReasonForm({
  busy,
  label,
  onSubmit,
}: {
  busy: boolean;
  label: string;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <UiCopy><form
      className="flex flex-wrap gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(reason);
      }}
    >
      <label className="min-w-0 flex-1">
        처리 사유
        <input
          required
          minLength={3}
          maxLength={200}
          className={fieldClass}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      <button disabled={busy} className={actionClass}>
        {label}
      </button>
    </form></UiCopy>
  );
}
function RequestCard({
  row,
  busy,
  closure,
  onSubmit,
}: {
  row: RequestRow;
  busy: boolean;
  closure: boolean;
  onSubmit: (status: string, response: string, start?: string) => void;
}) {
  const [status, setStatus] = useState("processing");
  const [response, setResponse] = useState("");
  const [start, setStart] = useState("");
  return (
    <UiCopy><article className="space-y-3 rounded-xl border border-outline-variant/30 p-5">
      <p className="font-bold">
        <span translate="no">{row.name}</span> · {statuses[row.status]}
      </p>
      {row.enrollment_id && (
        <p className="break-all text-sm">예약 {row.enrollment_id}</p>
      )}
      <p translate="no" className="whitespace-pre-wrap break-words">{row.reason}</p>
      {row.response && (
        <p translate="no" className="whitespace-pre-wrap text-primary">{row.response}</p>
      )}
      {["requested", "processing"].includes(row.status) && (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(
              status,
              response,
              start ? new Date(`${start}:00+09:00`).toISOString() : undefined,
            );
          }}
        >
          <label className="block">
            처리 상태
            <select
              className={fieldClass}
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="processing">처리 중</option>
              {row.kind === "cancel" && (
                <option value="apply_cancel">무료 확정 예약 취소 실행</option>
              )}
              {row.kind === "reschedule" && (
                <option value="apply_reschedule">일정 변경 실행</option>
              )}
              {!closure && <option value="resolved">처리 완료</option>}
              <option value="rejected">반려</option>
            </select>
          </label>
          {status === "apply_reschedule" && (
            <label className="block">
              변경할 일시 (한국 시간)
              <input
                required
                type="datetime-local"
                className={fieldClass}
                value={start}
                onChange={(event) => setStart(event.target.value)}
              />
            </label>
          )}
          <label className="block">
            회원에게 보낼 답변
            <textarea
              required
              minLength={3}
              maxLength={2000}
              className={fieldClass}
              value={response}
              onChange={(event) => setResponse(event.target.value)}
            />
          </label>
          {closure && (
            <p className="text-sm text-on-surface-variant">
              실제 삭제는 보관 의무와 거래 정리 확인 후 별도 계정 삭제 절차로
              진행합니다.
            </p>
          )}
          <button disabled={busy} className={actionClass}>
            답변·처리 상태 저장
          </button>
        </form>
      )}
    </article></UiCopy>
  );
}
function PayoutCard({
  row,
  busy,
  onSubmit,
}: {
  row: Payout;
  busy: boolean;
  onSubmit: (status: string, reference: string, reason: string) => void;
}) {
  const [status, setStatus] = useState("processing");
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  return (
    <UiCopy><article className="space-y-3 rounded-xl border border-outline-variant/30 p-5">
      <p className="font-bold">
        <span translate="no">{row.name}</span> · {row.amount.toLocaleString()} KRW · {statuses[row.status]}
      </p>
      {row.payout_reference && <p>은행 거래 증빙: {row.payout_reference}</p>}
      {["requested", "processing"].includes(row.status) && (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(status, reference, reason);
          }}
        >
          <label className="block">
            상태
            <select
              className={fieldClass}
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="processing">지급 처리 중</option>
              {row.status === "processing" && (
                <option value="completed">은행 송금 확인 완료</option>
              )}
              <option value="rejected">반려</option>
            </select>
          </label>
          <label className="block">
            은행 거래 증빙 번호
            <input
              required={status === "completed"}
              minLength={5}
              maxLength={200}
              className={fieldClass}
              value={reference}
              onChange={(event) => setReference(event.target.value)}
            />
          </label>
          <label className="block">
            처리 사유
            <input
              required
              minLength={3}
              maxLength={2000}
              className={fieldClass}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <button disabled={busy} className={actionClass}>
            실제 처리 결과 기록
          </button>
        </form>
      )}
    </article></UiCopy>
  );
}
function DemoForm({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (teacher: string, demo: boolean, reason: string) => void;
}) {
  const [teacher, setTeacher] = useState("");
  const [demo, setDemo] = useState(true);
  const [reason, setReason] = useState("");
  return (
    <UiCopy><form
      className="max-w-xl space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(teacher, demo, reason);
      }}
    >
      <label className="block">
        쌤 ID
        <input
          required
          className={fieldClass}
          value={teacher}
          onChange={(event) => setTeacher(event.target.value)}
        />
      </label>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          checked={demo}
          onChange={(event) => setDemo(event.target.checked)}
        />
        데모 계정으로 분류
      </label>
      <label className="block">
        확인 근거
        <input
          required
          minLength={3}
          maxLength={1000}
          className={fieldClass}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      <button disabled={busy} className={actionClass}>
        구분 저장
      </button>
    </form></UiCopy>
  );
}
