# GO SSAEM 2.0 Phase 1 구현 결과

로컬 브랜치 `feat/gossaem-campus-v2`에서 학생 공개 랜딩, 학생 로그인, 입학, 보호된 대시보드, 캠퍼스 목록, 개발 프리뷰를 구현했다. 기준은 원격 main과 일치하는 `c603cb62e864f670984df7f5d2b742598cc4a722`이다. 기존 학생 리뉴얼 브랜치의 내용은 이 기준에 포함돼 있다. 앞선 가격 파일럿 문서와 시안 2개는 원래 위치에 보존했다. [기준 점검](./00-current-system-audit.md)

## 학교와 캠퍼스 기능

- **학습** — 수업·선생님 검색은 기존 공개 데이터를 사용한다. 학생 로그인·입학은 기존 이메일·Google 인증과 역할 검사를 사용한다. 대시보드는 서버에서 확인한 학생의 일정·예약·학습·출석을 표시하며, 진행 중인 수업은 종료 시각까지 목록에 남는다. 다른 탭에서 로그아웃하면 이전 학생의 기록과 캠퍼스 프로필을 화면에서 가린다.
- **캠퍼스** — 공간 여섯 곳에 각각 일러스트, 용도, 예정 정원이 있다. 개발 프리뷰에서 장소를 골라 그림과 한국어 예문을 보고 목록으로 돌아갈 수 있다. 접속자 명단, 채팅, 캐릭터 이동, 꾸미기, 친구·동아리·경험치는 후속 범위다.
- **가격** — Basic $5는 예정 가격이다. 수업 판매·예약·청구·환불·교사 정산은 기존 교육 플랫폼의 상품과 원화 가격을 따른다.

## 변경 위치

| 범위 | 파일·디렉터리 |
|---|---|
| 학생·인증 경로 | `src/app/(main)/student/page.tsx`, `student/dashboard/page.tsx`, `student/campus/page.tsx`, `student/campus/preview/page.tsx`, `src/app/(auth)/login/page.tsx`, `src/app/(auth)/signup/student/page.tsx` |
| 학교 UI | [학교 컴포넌트와 전용 스타일](../../src/components/school) |
| 교육 데이터와 공간 | [학생 신원 확인](../../src/lib/school-identity.ts), [학생 학습 조회](../../src/lib/queries/schoolDashboard.ts), [공간·예문 카탈로그](../../src/lib/campus/rooms.ts) |
| 기존 시스템 연결 | `src/middleware.ts`, `src/app/(main)/layout.tsx`, `src/app/globals.css`, `src/components/shared/{TopNavigation,BottomNavigation,ChatFab,GoogleAuthButton}.tsx`, `src/components/features/auth/SignupForm.tsx`, `src/stores/auth-store.ts` |
| 플래그·그래픽·테스트 | [플래그](../../src/lib/school-flags.ts), [환경 예시](../../.env.local.example), [학교 일러스트와 국기](./05-asset-manifest.md), [Playwright](../../tests/campus-v2.browser.cjs), [인증·수업·탐색 회귀 검사](../../tests/google-auth.test.cjs) |

## 검증과 운영 범위

| 검사 | 기준 main | Phase 1 |
|---|---|---|
| 타입 검사·ESLint·프로덕션 빌드 | 모두 통과 | 모두 통과 |
| `npm test` | 131/131 | 133/133 |
| 신규 학교 화면 Playwright | 해당 없음 | 개발 서버·프로덕션 번들 통과. 6개 화면 × 6개 너비에서 가로 넘침·손상 이미지·콘솔 및 하이드레이션 오류 0건 |
| 접근·롤백 | 해당 없음 | 운영 환경 설정의 프리뷰 404, 플래그를 모두 끈 경우 기존 학생 화면 복귀와 신규 전용 경로 세 곳의 404 확인 |

빌드와 브라우저는 테스트 전용 연결값을 사용한다. [실제 실행 환경, 명령, 결과와 롤백](./07-testing-and-rollback.md)에 기준 커밋과 변경 후 결과를 구분했다. 실제 Google 제공자에서의 로그인, 외부 이메일 수신, 운영 데이터·결제, 모바일 실기기는 로컬 모의 검증에 포함되지 않는다. 운영 사이트 배포와 원격 브랜치 푸시를 수행하지 않았다. DB 마이그레이션, 모바일 앱 코드, 패키지 잠금 파일의 변경은 없다.

## 브라우저 캡처

모바일은 390px, 데스크톱은 1440px이다. 같은 디렉터리에 320·768·1024·1920px 결과도 있다. 대시보드의 학생과 수업은 검증용 데이터다. 캡처 파일은 로컬 `.tmp`에 보관하며 위 Playwright 검사로 다시 생성할 수 있다.

| 화면 | 데스크톱 | 모바일 |
|---|---|---|
| 학생 랜딩 | [1440px](../../.tmp/gossaem-v2/screenshots/01-student-landing-desktop.png) | [390px](../../.tmp/gossaem-v2/screenshots/01-student-landing-mobile.png) |
| 학생 로그인 | [1440px](../../.tmp/gossaem-v2/screenshots/02-student-login-desktop.png) | [390px](../../.tmp/gossaem-v2/screenshots/02-student-login-mobile.png) |
| 신입생 입학 | [1440px](../../.tmp/gossaem-v2/screenshots/03-student-admission-desktop.png) | [390px](../../.tmp/gossaem-v2/screenshots/03-student-admission-mobile.png) |
| 학생 대시보드 | [1440px](../../.tmp/gossaem-v2/screenshots/04-student-dashboard-desktop.png) | [390px](../../.tmp/gossaem-v2/screenshots/04-student-dashboard-mobile.png) |
| 캠퍼스 목록 | [1440px](../../.tmp/gossaem-v2/screenshots/05-campus-room-list-desktop.png) | [390px](../../.tmp/gossaem-v2/screenshots/05-campus-room-list-mobile.png) |
| 캠퍼스 프리뷰 | [1440px](../../.tmp/gossaem-v2/screenshots/06-campus-preview-desktop.png) | [390px](../../.tmp/gossaem-v2/screenshots/06-campus-preview-mobile.png) |

## 롤백과 후속 작업

캠퍼스 프리뷰만 닫으려면 `NEXT_PUBLIC_CAMPUS_PREVIEW=false`, 기존 학생 화면으로 돌아가려면 `NEXT_PUBLIC_SCHOOL_V2=false`로 다시 빌드한다. 운영 데이터를 복원하는 절차는 필요 없다. 다음 단계는 학생이 직접 저장하는 캐릭터, 분리된 스프라이트, 이동·충돌, 서버의 방 입장 검증이다. [그래픽 제작 목록](./05-asset-manifest.md) · [단계별 로드맵](./06-development-roadmap.md)
