# GO SSAEM 2.0 시작 시점 점검

2026년 11월 25일, 학생 웹 리뉴얼을 시작하기 전에 Git 이력과 교육 플랫폼의 코드, 로컬 실행 환경을 확인했다.

## 기준 코드와 작업 보존

| 항목 | 확인 결과 |
| --- | --- |
| 저장소 | `NAZCAcreative/goSsaem` |
| 시작 브랜치 | `main`. 시작 시 로컬과 원격 main은 `c603cb62e864f670984df7f5d2b742598cc4a722`에서 일치했다. |
| 기존 학생 리뉴얼 | `origin/feat/student-web-renewal-20261117`의 `6931bd8a202641a74bce22b56d23142b852ae9e9`은 기준 커밋의 조상이다. 학생 공개 랜딩·수업 탐색·공통 수업 카드가 main에 들어 있다. |
| 새 작업 브랜치 | `feat/gossaem-campus-v2`를 기준 커밋에서 생성했다. |
| 시작 시 추적 파일 변경 | 없음. |
| 시작 시 미추적 작업 | `docs/02-design/lesson-pricing-pilot.md`, `work/visualizations/lesson-price-pilot.html`, `work/visualizations/lesson-tier-discovery.html`을 기존 위치에 보존했다. |

## 실행 환경과 기준 검사

웹 루트와 `apps/mobile`은 각각 매니페스트, 잠금 파일, TypeScript 설정을 가진다. 웹 의존성은 저장소의 npm 잠금 파일을 사용했다. 로컬 설치에서 확인한 주요 버전은 Next.js 15.5.29, React·React DOM 18.3.1, TypeScript 5.9.3, Tailwind CSS 3.4.19, Zustand 4.5.7, TanStack Query 5.100.11, Supabase JS 2.112.2, Supabase SSR 0.12.4, Playwright 1.56.1이다. `CLAUDE.md`에 남아 있는 Next.js 14 표기와 현재 설치 버전이 다르다. [웹 매니페스트](../../package.json) · [프로젝트 규칙](../../CLAUDE.md) · [화면 디자인 규칙](../../designRule.skill)

기준 커밋 스냅샷에서 확인한 결과다. [변경 후 검증과 재현 절차](./07-testing-and-rollback.md)

| 기준 명령 | 결과 |
| --- | --- |
| `npm run type-check` | 통과 |
| `npm run lint` | 통과, 경고 0건 |
| `npm test` | 131개 통과, 실패 0개 |
| `npm run build` | 통과, 정적 페이지 82개 생성. 최초 Windows용 Next SWC 캐시 경로의 쓰기 권한 문제를 해소한 뒤 같은 기준 코드에서 재실행했다. |

## 사용자별 진입점과 권한

| 영역 | 기준 코드에서 확인한 동작 |
| --- | --- |
| 학생 공개 | 루트는 `/student`로 이동한다. `/student/home`, `/student/search`, `/student/teachers`, `/teachers/[id]`, `/lessons/[id]`는 비로그인 접근을 지원한다. |
| 학생 개인 | 예약 확인, 결제, 수업방 입장, 수강 기록과 채팅에는 계정이 필요하다. 수업 검색의 상품·선생님·선택 시각은 예약 확인 URL로 전달되고, 로그인 전에는 `next`에 원 경로와 쿼리를 보관한다. |
| 인증 | 이메일과 비밀번호, Supabase Google OAuth를 사용한다. 콜백은 인증 코드를 세션으로 교환하고 DB 프로필의 역할을 확인한다. 기존 회원 역할을 유지하며 역할 불일치와 잘못된 외부 목적지를 처리한다. 학생 가입 후 인증 메일 대기와 즉시 로그인은 서버가 반환한 세션에 따라 분기한다. |
| 강사 | `/teacher`는 공개 진입점이다. 전용 로그인, 가입, 신청·승인 이후 대시보드 경로가 있다. 미승인 계정은 기존 심사 경로를 거친다. |
| 관리자 | 관리자 레이아웃이 서버에서 사용자와 `admin_is_authorized` RPC 결과를 검증한다. 예약·환불·지급 처리는 별도 운영 RPC가 담당한다. |

[미들웨어](../../src/middleware.ts) · [인증 목적지 검사](../../src/lib/auth-redirect.ts) · [인증 콜백](../../src/app/auth/callback/route.ts) · [관리자 권한 검사](../../src/app/(main)/admin/layout.tsx)

## DB·결제·모바일 경계

- 저장소의 마이그레이션은 `0001`부터 `0059`까지 SQL 파일 60개다. `0017_chat_search.sql`과 `0017_home_curation.sql`의 버전 번호가 중복된다. 운영 DB의 마이그레이션 적용 이력과 실제 스키마는 이번 점검 대상에 포함하지 않았다. 기존 SQL을 유지하고 Phase 1 화면은 현재 스키마를 읽는다. [마이그레이션](../../supabase/migrations) · [기존 출시 인수인계](../03-build/launch-readiness-2026-11-16.md)
- 유료 주문은 서버가 예약 가격과 KRW 통화, 쿠폰과 정책 동의를 검증한다. 선생님 정산은 검증된 실결제와 완료된 수업에 연결된다. 기초 수업의 $5는 학교 소개용 예정 가격이다. [주문 SQL](../../supabase/migrations/0039_payment_orders.sql) · [결제 환경 분리](../../supabase/migrations/0049_test_payments.sql)
- 강사 모바일 앱 매니페스트는 앱 0.1.1, Expo 58.0.25, React Native 0.88.1, React 19.3.0을 지정한다. 앱이 웹과 같은 Supabase의 프로필, 채팅·알림, 예약·수업 접근 및 푸시 토큰을 사용한다. 예를 들어 `my_mobile_bookings`, `session_access`, `register_mobile_push_device`, 웹 서버의 `/api/mobile/push-test`에 의존한다. 학생 웹 작업은 이 계약을 그대로 사용한다. 실제 앱 기기 설치·외부 푸시 검증은 이번 웹 검사에 포함하지 않았다. [앱 매니페스트](../../apps/mobile/package.json) · [모바일 수업 조회](../../apps/mobile/src/Screens.tsx) · [모바일 푸시](../../apps/mobile/src/lib/push.ts)
