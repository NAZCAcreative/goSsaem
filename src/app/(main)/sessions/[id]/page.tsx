"use client";
import { useUiLanguage } from '@/lib/i18n/language';
import { UiCopy } from '@/lib/i18n/UiCopy';

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ServicePage, actionClass } from "@/components/shared/ServicePage";
import { sessionAccess, type SessionAccess } from "@/lib/queries/launch";
import { formatLessonTime } from "@/lib/time";
import { useAuthStore } from "@/stores/auth-store";
import { SessionMaterials } from "@/components/features/SessionMaterials";

export default function Page() {
  const { lang, t } = useUiLanguage();
  const params = useParams<{ id: string }>();
  const user = useAuthStore((state) => state.user);
  const [session, setSession] = useState<SessionAccess | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!user) return;
    let active = true;
    const load = () =>
      sessionAccess(params.id)
        .then((result) => {
          if (active) {
            setSession(result);
            setError("");
          }
        })
        .catch((cause) => {
          if (active) {
            setSession(null);
            setError(cause.message);
          }
        });
    void load();
    const timer = setInterval(() => void load(), 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [params.id, user]);
  return (
    <UiCopy><ServicePage
      title={session?.title ? <span translate="no">{session.title}</span> : "수업 대기실"}
      description="카메라·마이크와 인터넷 연결을 확인해주세요."
    >
      {error && (
        <p role="alert" className="text-error">
          {error}
        </p>
      )}
      {session && (
        <>
          <div className="rounded-xl border border-outline-variant/30 bg-surface p-6">
            <p className="font-semibold">
              {formatLessonTime(session.scheduledAt, undefined, lang)}
            </p>
            <p className="mt-2">{session.durationMinutes}분 수업</p>
            <p className="mt-3 text-on-surface-variant">
              {t("Entry window", "입장 시간")} · {formatLessonTime(session.opensAt, undefined, lang)} – {formatLessonTime(session.closesAt, undefined, lang)}
            </p>
          </div>
          {["scheduled", "ongoing"].includes(session.status) ? (
            <div className="space-y-2">
              <Link className={actionClass} href={session.isTeacher ? `/teacher/classroom/${session.id}` : `/student/campus/class/${session.id}`} data-session-classroom="">
                {t("Enter classroom", "교실 입장")}
              </Link>
              <p className="text-sm text-on-surface-variant">
                {session.isTeacher
                  ? t("The lesson is taught by video in this classroom. Start the class, check attendance and teach there.", "수업은 이 교실에서 화상으로 진행해요. 교실에서 수업을 시작하고, 출석을 확인하고, 화상으로 가르쳐요.")
                  : t("The lesson is held by video in this classroom. Go in and press “Enter lesson” once your teacher opens it.", "수업은 이 교실에서 화상으로 진행돼요. 교실에 들어가 선생님이 수업을 열면 “수업 들어가기”를 눌러 주세요.")}
              </p>
            </div>
          ) : (
            <p role="status">{t("This lesson is over or was cancelled.", "종료되었거나 취소된 수업입니다.")}</p>
          )}
          {session.isTeacher && (
            <Link
              className="inline-flex min-h-11 items-center text-primary"
              href={`/teacher/lessons/attendance?session=${session.id}`}
            >
              출석 관리
            </Link>
          )}
          <SessionMaterials
            sessionId={session.id}
            isTeacher={session.isTeacher}
          />
        </>
      )}
      <Link
        className="inline-flex min-h-11 items-center justify-center rounded-lg border border-outline-variant px-4 text-sm font-semibold text-primary"
        href="/support"
      >
        접속 문제 문의
      </Link>
    </ServicePage></UiCopy>
  );
}
