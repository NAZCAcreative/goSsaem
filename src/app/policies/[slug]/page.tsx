import { requestLanguage } from '@/lib/i18n/server';
import { translateUi } from '@/lib/i18n/messages';
import { UiCopy } from '@/lib/i18n/UiCopy';
import { notFound } from "next/navigation";
import { ServicePage } from "@/components/shared/ServicePage";
import { serviceConfig } from "@/lib/service-config";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

/** The documents as they were before administrators kept them: shown only if the kept ones cannot be read. */
const documents: Record<
  string,
  { title: string; sections: [string, string][] }
> = {
  terms: {
    title: "이용약관",
    sections: [
      [
        "서비스 범위",
        "GoSsaem은 한국어 쌤 검색, 수업 예약과 참여, 회원 간 소통 기능을 제공합니다. 상품별 수업 조건은 예약 전에 확인해야 합니다.",
      ],
      [
        "회원의 책임",
        "정확한 계정 정보를 사용하고 다른 회원의 계정·자료·수업 링크를 무단 사용하거나 공유하지 않아야 합니다.",
      ],
      [
        "거래와 문제 처리",
        "예약 확정 여부는 내 예약에서 확인합니다. 취소·변경·환불과 수업 분쟁은 해당 정책과 고객센터를 통해 처리합니다.",
      ],
    ],
  },
  privacy: {
    title: "개인정보처리방침",
    sections: [
      [
        "처리하는 정보",
        "가입·인증 정보, 이름·프로필, 수업·예약·결제 기록, 채팅·문의 내용 등 서비스 제공에 필요한 정보를 처리합니다.",
      ],
      [
        "접근과 보호",
        "수업·예약·문의 정보는 업무상 필요한 회원과 운영자에게 제한합니다. 결제 카드 정보는 결제사에서 처리하며 서비스가 카드 번호를 직접 입력받아 저장하지 않습니다.",
      ],
      [
        "권리 행사",
        "계정 화면에서 정보 수정과 탈퇴 요청을 할 수 있습니다. 거래·분쟁 등 보관 의무가 있는 정보는 삭제 대상과 구분해 처리합니다.",
      ],
    ],
  },
  refunds: {
    title: "취소·환불 안내",
    sections: [
      [
        "결제 전 예약",
        "결제 대기 예약은 예약 상세에서 취소할 수 있습니다. 대기 시간이 만료되면 좌석이 해제됩니다.",
      ],
      [
        "확정된 예약",
        "예약 상세에서 취소·일정 변경을 요청해주세요. 요청 접수만으로 취소나 환불이 확정되지는 않으며, 처리 결과를 확인해야 합니다.",
      ],
      [
        "수업 문제",
        "쌤 취소·미참여·접속 장애 등 문제가 발생하면 예약 번호와 발생 상황을 접수해주세요. 환불 금액과 처리 기준은 정식 정책 확정 후 안내합니다.",
      ],
    ],
  },
  teachers: {
    title: "쌤 운영·정산 안내",
    sections: [
      [
        "프로필과 수업",
        "실제 본인의 정보와 제공 가능한 수업을 등록하고, 수업 자료 사용 권한을 확보해야 합니다.",
      ],
      [
        "출석과 수업 완료",
        "수업 회차별 출석을 기록합니다. 결석은 정정할 수 있으며, 수업 종료와 기록을 기준으로 완료 상태가 반영됩니다.",
      ],
      [
        "정산과 지급",
        "정산 적립은 실제 은행 송금 완료와 다릅니다. 수수료·지급 주기·환불 차감 기준은 별도 확정된 계약과 안내를 따릅니다.",
      ],
    ],
  },
  community: {
    title: "커뮤니티·신고 안내",
    sections: [
      [
        "금지 행위",
        "사칭, 허위 경력·후기, 괴롭힘, 차별·위협, 불법 자료 공유, 결제·쿠폰 악용을 금지합니다.",
      ],
      [
        "신고",
        "고객센터에서 대상과 발생 시간·내용을 구체적으로 접수해주세요. 개인정보나 민감한 자료는 필요한 범위에서만 제출해주세요.",
      ],
      [
        "처리",
        "운영자는 신고 사실을 확인하고 필요한 이용 제한과 후속 조치를 안내합니다. 처리 결과에 대한 문의도 고객센터에서 접수할 수 있습니다.",
      ],
    ],
  },
};
type Section = { h: string; b: string; h_en?: string; b_en?: string };
type Kept = { slug: string; title: string; titleEn: string; version: number; effectiveOn: string; sections: Section[];
  next: { version: number; effectiveOn: string; note: string } | null; history: { version: number; effectiveOn: string; note: string }[] };
type Listed = { slug: string; category: string; title: string; titleEn: string };
const CATEGORIES: [string, string, string][] = [["service", "서비스 이용", "Using the service"], ["privacy", "개인정보", "Privacy"], ["payment", "결제·환불", "Payment and refunds"],
  ["teacher", "쌤", "Teachers"], ["community", "커뮤니티·수업", "Community and lessons"], ["consent", "동의 항목", "Consents"]];

/** The document as the administrators keep it (the version in effect today), and the others in effect, to list them. */
async function read(slug: string): Promise<{ doc: Kept | null; others: Listed[]; failed: boolean }> {
  try {
    const db = await createClient();
    const [one, all] = await Promise.all([db.rpc("public_policy", { p_slug: slug }), db.rpc("public_policies")]);
    return { doc: one.error ? null : one.data as unknown as Kept | null, others: all.error || !Array.isArray(all.data) ? [] : all.data as unknown as Listed[], failed: !!one.error };
  } catch { return { doc: null, others: [], failed: true }; }
}
export const dynamic = "force-dynamic";
export async function generateMetadata({
  params: paramsPromise,
}: {
  params: Promise<{ slug: string }>;
}) {
  const params = await paramsPromise;
  const lang = await requestLanguage(), { doc } = await read(params.slug);
  const title = doc ? (lang === "en" && doc.titleEn) || translateUi(doc.title, lang) : translateUi(documents[params.slug]?.title || "정책", lang);
  return {
    title: `${title} | GoSsaem`,
    robots: { index: serviceConfig.policiesPublished },
  };
}
export default async function Page({
  params: paramsPromise,
}: {
  params: Promise<{ slug: string }>;
}) {
  const params = await paramsPromise;
  const lang = await requestLanguage(), en = lang === "en";
  const { doc: kept, others, failed } = await read(params.slug);
  // The code's own copy stands in only when the kept documents could not be read at all.
  const old = failed ? documents[params.slug] : undefined;
  if (!kept && !old) notFound();
  const title = kept ? (en && kept.titleEn) || kept.title : old!.title;
  const sections: [string, string][] = kept ? kept.sections.map((section) => [(en && section.h_en) || section.h, (en && section.b_en) || section.b]) : old!.sections;
  const day = (value: string) => new Date(value + "T00:00:00+09:00").toLocaleDateString(en ? "en-US" : "ko-KR", { year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Seoul" });
  return (
    <UiCopy><ServicePage
      title={title}
      description={kept ? (en ? `Version ${kept.version} · in effect from ${day(kept.effectiveOn)}` : `버전 ${kept.version} · 시행일 ${day(kept.effectiveOn)}`) : `문서 버전 ${serviceConfig.policyVersion}`}
    >
      {!serviceConfig.policiesPublished && (
        <p
          role="status"
          className="rounded-xl border border-outline-variant/30 bg-surface-container-low p-5"
        >
          정식 정책 확정 전의 안내입니다. 사업자 정보·세부 조건을 확정한 후 정식
          문서가 공개됩니다. 현재 유료 서비스 개시 전입니다.
        </p>
      )}
      {kept?.next && (
        <p role="status" className="rounded-xl border border-primary/30 bg-primary/5 p-5 font-semibold" data-policy-next={kept.next.version}>
          {en ? `A new version (${kept.next.version}) takes effect on ${day(kept.next.effectiveOn)}.` : `새 버전(${kept.next.version})이 ${day(kept.next.effectiveOn)}부터 시행됩니다.`}
          {kept.next.note && <span className="mt-1 block font-normal text-on-surface-variant">{kept.next.note}</span>}
        </p>
      )}
      {sections.map(([heading, body], index) => (
        <section key={index}>
          <h2 className="text-lg font-bold">{heading}</h2>
          <p className="mt-3 whitespace-pre-line leading-8 text-on-surface-variant">{body}</p>
        </section>
      ))}
      {kept && kept.history.length > 1 && (
        <details className="rounded-xl border border-outline-variant/30 p-4 text-sm" data-policy-history="">
          <summary className="min-h-11 cursor-pointer font-semibold">{en ? "Earlier versions" : "개정 이력"}</summary>
          <ul className="mt-2 space-y-1 text-on-surface-variant">{kept.history.map((item) => <li key={item.version}>{en ? `Version ${item.version} · ${day(item.effectiveOn)}` : `버전 ${item.version} · ${day(item.effectiveOn)} 시행`}{item.note ? ` · ${item.note}` : ""}</li>)}</ul>
        </details>
      )}
      {others.length > 1 && (
        <nav aria-label={en ? "All terms and policies" : "전체 약관·정책"} className="space-y-3 rounded-xl bg-surface-container-low p-5" data-policy-list="">
          <h2 className="font-bold">{en ? "All terms and policies" : "전체 약관·정책"}</h2>
          {CATEGORIES.map(([key, ko, english]) => { const list = others.filter((item) => item.category === key); return list.length ? (
            <div key={key} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
              <span className="w-28 shrink-0 font-semibold text-on-surface-variant">{en ? english : ko}</span>
              {list.map((item) => <Link key={item.slug} href={"/policies/" + item.slug} aria-current={item.slug === params.slug ? "page" : undefined} className={"inline-flex min-h-11 items-center underline-offset-4 hover:underline " + (item.slug === params.slug ? "font-bold text-on-surface" : "text-primary")}>{(en && item.titleEn) || item.title}</Link>)}
            </div>) : null; })}
        </nav>
      )}
    </ServicePage></UiCopy>
  );
}
