"use client";
import { UiCopy } from '@/lib/i18n/UiCopy';
import { SchoolBrand } from "./SchoolBrand";
import { ProfileFlag } from "./ProfileFlag";
import { SchoolLanguageSelect } from "@/components/school/SchoolUI";
import { studentHomeFor } from "@/lib/campus/campus-menu";
import { CountBadge } from "./CountBadge";
import { usePlazaOpen } from '@/lib/sitePlaces';
import { schoolEnabled } from "@/lib/school-flags";
import { useStudentMenu } from "./StudentMenu";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bell,
  BookOpen,
  ChevronDown,
  Compass,
  GraduationCap,
  Home,
  MessageCircle,
  Search,
  Shirt,
  Settings,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { useAuthStore } from "@/stores/auth-store";
import { isNavItemActive, useNavigationStore } from "@/stores/navigation-store";
import { LogoutButton } from "./LogoutButton";
import styles from "./StudentNavigation.module.css";

const icons: Record<string, typeof Home> = {
  "s-home": Home,
  "s-search": Compass,
  "s-bookings": BookOpen,
  "s-chat": MessageCircle,
  "s-profile": UserRound,
};
export function StudentNavigation({
  landing = false,
  unreadCount = 0,
  onNotifications,
  isAdmin = false,
  schoolWorkspace,
}: {
  landing?: boolean;
  unreadCount?: number;
  onNotifications?: () => void;
  isAdmin?: boolean;
  schoolWorkspace?: "school" | "service";
}) {
  const user = useAuthStore((s) => s.user),
    ready = useAuthStore((s) => s.isHydrated);
  const plazaIsOpen = usePlazaOpen(), studentHome = studentHomeFor(plazaIsOpen);
  const student = ready && user?.role === "student" ? user : null;
  const pathname = usePathname();
  const saved = useNavigationStore((s) => s.getItems)("student").filter(
    (item) =>
      item.isActive && !/^\/(teacher|signup\/teacher)([/?#]|$)/.test(item.href),
  );
  // The school has one student menu, the same on every screen; only the old site still reads the saved one.
  const school = useStudentMenu(Boolean(student));
  const items = schoolEnabled
    ? school.map((item) => ({ id: item.key === "find" ? "s-search" : item.key, label: item.label, href: item.href, active: item.active, Icon: item.Icon }))
    : saved.map((item) => ({ id: item.id, label: item.label, href: student && item.href === "/student" && !schoolWorkspace ? "/student/home" : item.href,
        active: isNavItemActive(item, pathname), Icon: icons[item.id] || Compass }));
  const [open, setOpen] = useState<"discover" | "account" | null>(null);
  const wrapper = useRef<HTMLElement>(null),
    discoverButton = useRef<HTMLButtonElement>(null),
    accountButton = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => setOpen(null), [pathname]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !wrapper.current?.contains(event.target)
      )
        setOpen(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(null);
        (open === "discover" ? discoverButton : accountButton).current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <UiCopy><header
      ref={wrapper}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(null);
      }}
      className={`global-top-nav ${styles.header}`}
      data-student-navigation
      data-school-navigation={schoolWorkspace}
      data-landing-header={landing || undefined}
    >
      <div className={styles.inner}>
        {/* A teacher looking at a student page goes straight back to their dashboard, not to the student welcome page first. */}
        <SchoolBrand href={ready && user?.role === "teacher" ? "/teacher/home" : schoolEnabled && student ? studentHome : "/student"} label={ready && user?.role === "teacher" ? "홈으로 이동" : "고쌤 학생 홈"} />
        <nav aria-label="학생 상단 메뉴" className={styles.navigation}>
          {items.map(({ active, Icon, href, ...item }) => {
            return (
              <div key={item.id} className={styles.navItem}>
                <div
                  className={`${styles.navPill} ${active ? styles.active : ""}`}
                >
                  <Link href={href} aria-current={active ? "page" : undefined}>
                    <Icon size={17} aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                  {item.id === "s-search" && (
                    <button
                      ref={discoverButton}
                      onClick={() =>
                        setOpen((value) =>
                          value === "discover" ? null : "discover",
                        )
                      }
                      className={styles.expand}
                      aria-label="수업과 쌤 탐색 메뉴"
                      aria-expanded={open === "discover"}
                      aria-controls={`${id}-discover`}
                    >
                      <ChevronDown
                        size={14}
                        className={open === "discover" ? styles.rotated : ""}
                      />
                    </button>
                  )}
                </div>
                {item.id === "s-search" && open === "discover" && (
                  <div id={`${id}-discover`} className={styles.discovery}>
                    <p className={styles.menuEyebrow}>
                      <Sparkles size={14} />
                      배움을 찾는 두 가지 방법
                    </p>
                    <Link href="/student/search" onClick={() => setOpen(null)}>
                      <span className={styles.menuIcon}>
                        <BookOpen size={22} />
                      </span>
                      <span>
                        <strong>수업으로 찾기</strong>
                        <small>관심 주제와 가능한 일정으로</small>
                      </span>
                      <ArrowUpRight size={17} />
                    </Link>
                    <Link
                      href="/student/teachers"
                      onClick={() => setOpen(null)}
                    >
                      <span className={`${styles.menuIcon} ${styles.peach}`}>
                        <Users size={22} />
                      </span>
                      <span>
                        <strong>쌤으로 찾기</strong>
                        <small>소개·전문 분야·후기를 살펴보세요</small>
                      </span>
                      <ArrowUpRight size={17} />
                    </Link>
                    <div className={styles.menuFooter}>
                      <GraduationCap size={16} />
                      <Link href="/guide" onClick={() => setOpen(null)}>
                        처음 이용하시나요? 이용 안내
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <div className={styles.actions}>
          <span className={styles.schoolLanguage}><SchoolLanguageSelect /></span>
          <Link
            href="/student/search"
            className={styles.mobileSearch}
            aria-label="수업 찾기"
          >
            <Search size={21} />
          </Link>
          {student ? (
            <>
              {onNotifications ? (
                <button
                  className={styles.iconButton}
                  aria-label={unreadCount ? `알림 ${unreadCount}개` : "알림"}
                  onClick={onNotifications}
                >
                  <Bell size={20} />
                  <CountBadge count={unreadCount} />
                </button>
              ) : (
                <Link
                  href="/notifications"
                  aria-label="알림"
                  className={styles.iconButton}
                >
                  <Bell size={20} />
                </Link>
              )}
              <div className={styles.accountWrap}>
                <button
                  ref={accountButton}
                  className={styles.account}
                  aria-expanded={open === "account"}
                  aria-controls={`${id}-account`}
                  onClick={() =>
                    setOpen((value) => (value === "account" ? null : "account"))
                  }
                  aria-label="내 계정 메뉴"
                >
                  <span className={styles.avatar}>
                    {student.name?.slice(0, 1) || "나"}
                  </span>
                  <span className={styles.accountName}>
                    <span translate={student.name ? "no" : undefined}>{student.name || "학생"}</span>님
                  </span>
                  <span className={styles.accountFlag}><ProfileFlag flag={student.displayFlag} symbolOnly /></span>
                  <ChevronDown size={14} />
                </button>
                {open === "account" && (
                  <div id={`${id}-account`} className={styles.accountMenu}>
                    <strong>오늘도 반가워요, <span translate={student.name ? "no" : undefined}>{student.name || "학생"}</span>님</strong>
                    <Link href="/student/profile" onClick={() => setOpen(null)}>
                      <UserRound size={17} />내 정보
                    </Link>
                    <Link href="/student/profile/avatar" prefetch={false} onClick={() => setOpen(null)}>
                      <Shirt size={17} />내 아바타
                    </Link>
                    <Link href="/account" onClick={() => setOpen(null)}><Settings size={17} />설정</Link>
                    <Link href="/student/report" onClick={() => setOpen(null)}>
                      <GraduationCap size={17} />
                      학습 기록
                    </Link>
                    {isAdmin && (
                      <Link href="/admin">
                        <ShieldCheck size={17} />
                        관리자
                      </Link>
                    )}
                    <LogoutButton />
                  </div>
                )}
              </div>
            </>
          ) : ready ? (
            <>
              <Link
                href={schoolWorkspace ? "/login?role=student&next=%2Fstudent" : "/login?role=student&next=%2Fstudent%2Fhome"}
                className={styles.login}
              >
                로그인
              </Link>
              <Link href="/signup/student" className={styles.join}>
                입학하기 <ArrowUpRight size={16} />
              </Link>
            </>
          ) : (
            <span
              className={styles.authLoading}
              aria-label="로그인 상태 확인 중"
            />
          )}
        </div>
        {open && (
          <button
            className={styles.mobileClose}
            onClick={() => setOpen(null)}
            aria-label="메뉴 닫기"
          >
            <X size={18} />
          </button>
        )}
      </div>
    </header></UiCopy>
  );
}
