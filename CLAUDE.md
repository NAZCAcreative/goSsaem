# VORA / goSsaem (KoreaLingoBridge)

외국인을 위한 한국어 튜터 예약/매칭 플랫폼 (Korean tutor booking & matching marketplace for foreigners). 예약·결제·정산 위에 자체 화상 교실과 학생 캠퍼스(광장·기숙사 방)가 올라가 있다.

## Project Level

**Dynamic** — Next.js 15 + Supabase (Postgres + Auth + Realtime + Storage) + Google Stitch MCP

## Tech Stack

- **Frontend**: Next.js 15 (App Router), React 18, TypeScript, Tailwind CSS
- **State**: Zustand (auth, 알림, 수업 초안 등), TanStack Query (server state)
- **Backend**: Supabase — Postgres(RLS, RPC) + Auth + Realtime + Storage, `pg_cron`
- **3D/캠퍼스**: three.js (교실·기숙사 방), 캔버스 광장
- **화상**: WebRTC 자체 교실 (`/api/call`, 릴레이 경로 포함), MediaPipe 배경
- **Mobile**: `apps/mobile` — 선생님용 Expo 앱 (별도 package)
- **MCP**: Google Stitch (`stitch` server in `.mcp.json`)
- **Validation**: Zod + react-hook-form
- **Deployment**: Vercel (운영 주소 `https://gossaem.com`, 이전 주소 `https://vora-bice.vercel.app`, `main`만 배포)

## Domain Concepts

VORA는 강의 콘텐츠형 LMS가 아니라 **선생님-학생 예약/매칭 마켓플레이스**다. 그룹 강의가 기본 상품이고 1:1 레슨도 지원한다.

| Term | Description |
|------|-------------|
| TeacherProfile (선생님 프로필) | 선생님 공개 프로필(소개, 경력, 전문분야, 평점) |
| TeacherLesson (수업 상품) | 선생님이 등록하는 수업 유형(그룹 기본 / 1:1 / 무료체험), 가격, 정원 |
| LessonSession (수업 회차) | 실제 예약 가능한 특정 일시의 수업 1회 |
| Enrollment (예약) | 학생이 특정 `LessonSession`에 참여 신청한 레코드 |
| AttendanceRecord (출석) | 예약 건별 출석/지각/결석 상태 |
| Payment / Coupon | 결제 트랜잭션과 쿠폰 |
| Review | 수업 후기 + 선생님 답변 |
| ChatRoom / ChatMessage | 선생님-학생 1:1 채팅 |
| Notification | 수업 임박/예약 상태/채팅/결제/정산 알림 |
| Settlement / WithdrawalRequest | 선생님 정산 및 출금 |
| LanguageLevel | beginner / elementary / intermediate / advanced / topik1 / topik2 |

초기 스키마: `supabase/migrations/0001_init.sql`, 이후 변경은 번호순 마이그레이션(현재 0168까지). TypeScript 타입: `src/types/index.ts`(도메인), `src/types/database.generated.ts`(`npm run db:types`로 생성).

## Folder Structure

```
src/
├── app/
│   ├── (auth)/          # login, signup, register, forgot-password, reset-password, verify-email
│   ├── (onboarding)/
│   ├── (main)/
│   │   ├── student/     # 대시보드, 검색, 예약, 결제, 채팅, 캠퍼스(광장·내 방) ...
│   │   ├── teacher/     # 홈, 수업 등록·관리, 출석, 채팅, 프로필, 정산·출금, 공유 허브 ...
│   │   ├── admin/       # 관리자 콘솔
│   │   ├── teachers/[id], lessons, sessions, account, awards   # 공용
│   │   └── notifications, notification-settings, support
│   ├── api/             # call, campus, geo, jobs, mobile, payments
│   ├── auth/callback    # 매직링크/OAuth/비밀번호 재설정 콜백
│   └── policies, guide, faq, teach
├── components/
│   ├── shared/          # 내비게이션, 알림, Toast 등
│   ├── features/        # admin, auth, chat, lesson, teacher + 수업 탐색 컴포넌트
│   ├── campus/          # 광장·아바타·교실 장면
│   └── school/
├── hooks/
├── lib/
│   ├── supabase/        # client.ts(브라우저), server.ts(RSC/Route Handler)
│   ├── queries/         # Supabase 조회·RPC 래퍼
│   ├── server/          # 서버 전용(결제, 아바타 등)
│   ├── campus/          # 광장 서버·3D 방
│   └── i18n/            # 영어 문구(한국어 원문 → 영어)
├── stores/              # Zustand 스토어
└── types/

supabase/migrations/     # SQL 마이그레이션 (번호순)
tests/                   # node:test (*.test.cjs), 브라우저 검수 (*.browser.cjs)
apps/mobile/             # 선생님용 Expo 앱
docs/                    # 계획·구현 기록·검수 증거
```

## Commands

```
npm run dev          # 포트 3005
npm run type-check
npm run lint
npm test             # tests/*.test.cjs
npm run db:types     # database.generated.ts 재생성
npm run release:check  # 출시 전 환경 변수 준비 상태
```

## Key Env Vars

`.env.local.example` 참고. `.env.local`은 git에 커밋하지 않는다.

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...   # 서버 전용
PAYMENTS_ENABLED=false          # Toss 키가 준비될 때까지 유료 결제 차단
```

## 봇 방지 (Cloudflare Turnstile)

이메일 로그인·가입·재설정 메일 요청은 Turnstile 토큰을 함께 보낸다(`src/lib/captcha.ts`, 폼에는 위젯이 없고 전송할 때 확인한다). 선생님 앱은 `/api/mobile/captcha` 페이지를 웹뷰로 열어 토큰을 받는다. `NEXT_PUBLIC_TURNSTILE_SITE_KEY`가 없으면 확인 없이 동작한다. 비밀 키는 Supabase Auth의 CAPTCHA 설정에만 들어간다. 위젯의 허용 호스트는 `gossaem.com`과 `localhost`다.

## DB 마이그레이션 적용

저장소에 Supabase CLI 링크가 없다. 새 마이그레이션은 Management API로 파일 단위로 적용하고 `supabase_migrations.schema_migrations`에 기록한다. 운영 장부에 0067·0068이 비어 있으므로 `supabase db push --linked`는 쓰지 않는다(0068은 유료 결제 배포 때 함께 적용).

## Status

예약·결제(무료/테스트)·채팅·알림·정산·수업자료, 자체 화상 교실, 캠퍼스 광장·기숙사, 관리자 콘솔, 선생님 공유 허브·레벨까지 구현돼 운영 DB(0168)와 `main`에 반영돼 있다. Google 로그인과 `/auth/callback`은 배선 완료.

남은 과제(외부 계정·결정 필요):

- 유료 결제: Toss 계약·키 → `PAYMENTS_ENABLED=true`, 0068 적용
- Apple 소셜 로그인: Apple 개발자 계정에 OAuth 앱 등록
- 메일: Supabase Auth 메일은 Resend SMTP(`no-reply@gossaem.com`, 도쿄 리전, Free 요금제 하루 100통)로 나간다. 앱이 직접 보내는 알림 메일(`/api/jobs/maintenance`)도 같은 키로 켜져 있다. 발송량이 하루 100통에 가까워지면 Pro로 올린다
- 모바일 앱: Expo 프로젝트·Firebase 연결, 실기기 푸시 검증
- 캠퍼스 1차 오픈 잔여: `docs/01-plan/campus-world-v1/index.html`의 "1차 오픈까지 남은 일"
- 보류 버그: `docs/03-build/deferred-bugs-2026-12-04.md`

## Mandatory Design Rule

Before any UI, layout, responsive, navigation, modal, button, form, notification, booking, chat, lesson-management, attendance, settlement, or profile design work, read and follow `designRule.skill` in the repository root. Treat it as the project-level design skill and keep new screens consistent with those rules.
