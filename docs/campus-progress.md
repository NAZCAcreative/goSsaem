# GO SSAEM 캠퍼스 광장

2026-11-30 KST · 개발 브랜치 `feat/campus-plaza-playable` · 기존 캠퍼스 기준 커밋 `06bd6ff`

학생 홈에서 걸어 들어가는 첫 번째 광장이다. 기존 학교 로그인과 학생 프로필을 사용한다. 추가 요청에 따라 같은 광장의 학생이 서로의 위치·옷·동작을 보고 한국어로 채팅할 수 있게 했다. 카페와 교실은 문 앞까지 걸어가는 목적지다.

## 직접 체험

```powershell
npm ci
npm run dev:campus-local
```

의존성이 설치돼 있으면 두 번째 명령만 실행한다. 로컬 웹은 3005, 합성 계정 인증은 33855를 사용한다. 루프백 서버와 로컬 Postgres 호환 DB(PGlite)를 사용하며 외부 키는 필요하지 않다.

1. [학생 홈](http://localhost:3005/student)에서 **Try as a test student**를 선택하면 한 명으로 바로 시작한다. 학생 대시보드의 **Enter campus / 캠퍼스 입장**을 누른다. 로그인한 학생은 [광장 바로가기](http://localhost:3005/student/campus/plaza)로 들어갈 수도 있다.
2. 두 학생으로 체험하려면 일반 창과 시크릿 창 또는 두 브라우저 프로필에서 각각 [학생 로그인](http://localhost:3005/login?role=student)을 연다. Hana는 `hana@campus.invalid`, Ken은 `ken@campus.invalid`이다. 두 계정의 로컬 전용 비밀번호는 `only-for-this-local-fixture`다. 같은 비밀번호를 쓰는 세 번째 계정은 `mina@campus.invalid`다.
3. 두 창에서 **캠퍼스 입장**을 누른다. Hana로 분수 맞은편 바닥을 누르고 Ken의 화면을 본다. **내 아바타**에서 상의와 다른 부위를 바꾼다. **취소**하면 이전 옷으로 돌아가고, **저장하고 입기**를 누르면 Ken에게도 새 옷이 보인다. 동작 막대에서 손 흔들기·인사하기·춤추기를 선택한다.
4. 데스크톱 오른쪽 채팅창 또는 모바일 하단 **채팅**에서 “같이 카페에 갈까요?”를 보내고 Ken으로 답한다. 말풍선은 5초간 보인다. 상단의 집 버튼을 누르면 입장한 학생 홈으로 돌아간다.
5. [두 학생 배치 검수](http://localhost:3005/student/campus/plaza?fitting=1)는 분수 앞에 **검수용** 이름표와 샘플 말풍선을 추가한다. 목록과 접속자 수는 서버에 실제로 연결된 학생만 센다.

## 지도와 아트

고정 시점 2.5D다. 건물·잔디·돌길·벤치는 바닥 원화에 있고, 벚나무·분수 앞면·건물 윤곽·캐릭터·이름표·말풍선은 독립 레이어다. 발의 월드 Y로 표시 순서를 정한다. 판 전체에 동일한 변환을 적용하고 클릭·터치 시 그 역변환을 읽는다. 모바일은 학생을 따라가는 카메라를 사용한다.

| 월드 대상 | 좌표 또는 영역 | 다음 단계의 용도 |
| --- | --- | --- |
| 광장 | `plaza`, 1536 × 1024 | 원점은 왼쪽 위, 단위는 원화의 투영 픽셀 |
| 첫 학생의 발 | (842, 826) | 접속 중인 학생이 차지하면 두 번째 학생은 우선 (600, 833)에서 합류 |
| 피팅 샘플 | (600, 833) | 샘플 이름표·말풍선 여백을 보는 위치 |
| 학생 카페 | `id=cafe`, `roomId=cafe`, 중심 (1234, 653), 반지름 (35, 15) | 문턱 타원에 들어가면 안내, 나가면 닫힘 |
| 한국어 교실 | `id=classroom`, `roomId=classroom`, 중심 (705, 455), 반지름 (41, 16) | 같은 규칙 |
| 분수 | 중심 (666, 666), 반지름 (120, 61) | 우회 대상 |
| 벚나무 두 그루 | (310, 611), (996, 748) | 줄기 바닥 충돌과 수관 가림을 분리 |

경로 탐색은 14픽셀 간격의 8방향 A*와 최대 3픽셀 간격의 선분 충돌 검사를 사용한다. 클릭한 최종 좌표까지 경로를 다듬고 키보드 이동에도 동일한 충돌 기하를 적용한다. 입구 상태가 바뀌면 `entranceAt` 결과가 `onEntrance`로 전달된다. [지도와 입구](../src/lib/campus/plaza-map.ts) · [경로 탐색](../src/lib/campus/plaza-navigation.ts) · [카메라와 입력](../src/components/campus/plaza-controller.ts)

- 대화에 첨부된 Campus Plaza 이미지를 구도·색·광원의 기준으로 사용했다. 첫 장면에서 교실에 시계탑이 묻히고 분수가 커 보였다. 재제작한 원화에서 시계탑을 높이고 분수를 낮췄으며, 카페 접근로에 두 번째 벚나무를 배치했다. [첫 데스크톱](campus-evidence/first-desktop-plaza.webp) · [수정 후 데스크톱](campus-evidence/desktop-plaza.webp) · [첫 모바일](campus-evidence/first-mobile-plaza.webp) · [수정 후 모바일](campus-evidence/mobile-plaza.webp)
- 배경·벚나무·디딤돌 및 학생 아트는 이 프로젝트를 위해 ImageGen으로 생성하고 레이어·투명도·발 위치를 가공했다. 월드 원본과 생성 문구를 보존했다. 지도 텍스처는 `node scripts/prepare-plaza-art.cjs`로 재생성한다. 학교 홈에는 별도의 작은 엽서를 사용한다. [원화와 생성 이력](campus-art/generation.json) · [광장 원본](campus-art/plaza.png) · [학생 아트와 조합 출처](campus-student-art.md)
- 기존 학생 홈·강의·교사 업무 화면에 공통 학교색, 문장, 타일과 목재 계열 강조색을 적용했다. 기존 원화, 로그인 방식과 클래식 테마 선택을 보존했다. 저장소에 `AGENTS.md` 또는 정확한 이름의 `GOSSAEM_CAMPUS_PROMPT.txt`는 없었다. 대화의 전체 요구사항과 제공된 `GOSSAEM_CAMPUS_MAP_PROMPT.txt`를 참고했다. [대표 웹 화면 6곳](campus-evidence/school-surfaces.webp)

## 지도 브라우저 인수표

실행 명령은 `node tests/plaza-walk.browser.cjs`다. 독립 검수자가 실제 Chrome에서 마우스, 키보드, 터치 에뮬레이션으로 실행했다. [재현 스크립트](../tests/plaza-walk.browser.cjs) · [실측 JSON](campus-evidence/playwright.json)

| 상태 | 합격 조건 | 관찰 결과와 증거 | 남은 검수 |
| --- | --- | --- | --- |
| 통과 | 학생 홈 → 광장 → 원래 홈 | `/student`, `/student/home`, `/student/dashboard` 왕복. 홈에서 플레이 텍스처 선행 요청 0건. [대시보드](campus-evidence/student-dashboard.webp) | — |
| 통과 | 분수 너머 한 번 클릭·탭 | (842, 826)에서 (591, 525)까지 421월드 픽셀 이동. 분수 타원을 통과하지 않았다. [경로 기록](campus-evidence/playwright.json) | — |
| 통과 | 같은 벚나무 앞뒤에서 가림 변화 | 첫 검수에서 보이는 학생 픽셀이 앞 4,576개에서 뒤 412개로 줄었다. 카페 길의 수관 아래도 통과했다. [앞](campus-evidence/cherry-front.webp) · [뒤](campus-evidence/cherry-back.webp) · [카페 길](campus-evidence/mobile-cafe-cherry.webp) | — |
| 통과 | 카페·교실 각각 왕복, 올바른 곳에서만 안내 | 두 입력 방식에서 문턱에 도착하고 벗어나면 이름이 닫혔다. [카페 데스크톱](campus-evidence/desktop-cafe.webp) · [카페 모바일](campus-evidence/mobile-cafe.webp) | 방 내부는 후속 |
| 통과 | 화면 크기 변경 후에도 같은 좌표 | 1440×900, 390×844, 974×738, 430×812에서 카페 도착점이 일치했다. 모바일 기본 시야는 약 427월드 픽셀 폭이다. [화면별 측정](campus-evidence/playwright.json) | 실물 휴대전화·Safari |
| 통과 | 두 학생의 옷·이름·말풍선 여백 | 첫 피팅 검수의 말풍선 간격은 46.7 CSS px. 검수 샘플은 명시적으로 표시된다. [두 학생 배치](campus-evidence/two-student-fitting.webp) | — |
| 통과 | 실제 캡처를 보고 가장 큰 시각 차이를 수정 | 시계탑 실루엣, 분수 크기, 모바일 시작 시야를 고친 뒤 재검수했다. [초기 시각 검토](campus-evidence/first-look.json) · [최종 광장](campus-evidence/desktop-plaza.webp) | 같은 벚나무 원화 반복과 균일한 잔디 질감 |

첫 광장 단독 검수에서 디자인은 94/100(구도 37/40, 빛·재질 23/25, 아바타·여백 19/20, 모바일·UI 15/15), 7개 기능 항목은 100/100이었다. 이 점수는 광장 인수표에 해당한다.

## 실시간 연결과 저장

브라우저는 같은 출처의 `/api/campus/plaza`에서 SSE를 구독하고 조작을 POST로 보낸다. 서버가 학교 세션에서 학생 역할·ID·이름을 확인한다. 같은 학생의 여러 탭은 한 명으로 센다. 확정 착장과 채팅은 개발 서버의 `.tmp/campus-local/plaza-db/`에 저장하고 현재 접속·위치·동작은 메모리에 둔다. 로컬 계정 전용 단일 서버 구성이며 운영 배포는 별도 결정이다.

- 접속할 때마다 현재 인원·착장과 최근 메시지 80개를 받는다. 전송은 세션에 귀속되며 재연결 후 이전 세션에서 늦게 온 조작을 무시한다. 학생·방·전송 키의 DB 고유 제약으로 채팅 재시도가 같은 메시지 ID를 돌려준다. [서버](../src/lib/campus/plaza-server.ts) · [DB](../src/lib/campus/plaza-database.ts) · [클라이언트 동기화](../src/components/campus/usePlazaRoom.ts)
- 기본 모델, 피부톤, 머리 모양, 머리색, 상의, 하의, 신발, 액세서리를 선택한다. 기본 제공품은 자유롭게 장착한다. 옷장, 프로필 초상화, 접속 목록, 지도에서 동일한 외형 데이터를 사용한다. 대기·걷기와 손 흔들기·고개 인사·춤추기를 구별한다. [외형 규격](../src/lib/campus/plaza-avatar.ts) · [옷장과 초상화](../src/components/campus/PlazaAvatar.tsx)

## 전체 제품 인수 진행표

| 제품 단계 | 상태 | 합격 조건·결과 | 명령·증거 | 남은 일 |
| --- | --- | --- | --- | --- |
| 1. 학교의 첫인상 | 광장 시각 검수 통과 | 새 광장, 학교 헤더, 학생 공간, 모임 바닥, 소형 화면의 근접 시야 | `node tests/plaza-walk.browser.cjs` · [데스크톱](campus-evidence/desktop-plaza.webp) · [모바일](campus-evidence/mobile-plaza.webp) | 방 내부의 미술 검수 |
| 2. 탐색과 입장 | 광장 탐색·문턱 완료 | 장애물 우회와 두 문 앞 왕복 | 같은 명령 · [지도 인수 기록](campus-evidence/playwright.json) | 카페·교실 내부, 문·방 목록에서 실제 방 전환 |
| 3. 학생과의 대화 | 광장 실시간 통합 | 같은 광장의 위치·동작·확정 외형·한글 채팅·접속자 동기화 | `node tests/plaza-social.browser.cjs`, `node --test tests/plaza-room.test.cjs` | 카페와 광장 간 메시지 격리 및 세 학생 방 이동 |
| 4. 꾸미기와 구매 | 부위 편집·저장 구현 | 미리보기·취소·저장, 학생별 장착 외형 복구 | 같은 소셜·DB 검수 · [학생 아트](campus-student-art.md) | 상품 가격·소유권·코인 원장과 중복 구매 트랜잭션 |
| 5. 종합 검수 | 광장 범위에서 실행 | 데스크톱·모바일, 두 계정, 재접속과 동시성 | 아래 검증 기록 | A/B/C 전체 시나리오, 실기기 키보드, 20개 실브라우저의 걷기·채팅·스크롤 및 운영 성능 |

## 2인 인수 기록

Windows, Node 24.18.1, Chrome 158.0.8127.37, Playwright 1.56.1. Hana는 1440×900 데스크톱, Ken은 390×844 터치 에뮬레이션으로 서로 다른 브라우저 저장소에서 인증했다. 자동화가 실제 계정 두 개를 기존 로그인 폼으로 접속시켰다. [소셜 검수 코드](../tests/plaza-social.browser.cjs) · [결과와 좌표·픽셀 측정](campus-evidence/social-playwright.json)

| 상태 | 검증한 동작 | 증거 |
| --- | --- | --- |
| 통과 | Hana 단독 1명 → Ken 합류 2명 → 퇴장 1명. 같은 계정의 다중 탭과 검수용 샘플을 구분한다. | [데스크톱 두 학생](campus-evidence/social-desktop-plaza.webp) · [모바일 두 학생](campus-evidence/social-mobile-plaza.webp) |
| 통과 | Hana가 분수를 돌아 (649, 520)에 멈추자 Ken에게 보이는 Hana의 발과 정지 방향도 일치했다. 손 흔들기·고개 인사·춤이 Ken 화면에서 서로 다른 자세로 나타났다. | [동작 비교](campus-evidence/social-motions.webp) |
| 통과 | 8개 외형 선택을 각각 바꾸어 픽셀 변화를 측정했다. 저장 전에는 Ken에게 기존 옷이 보였다. 취소·장착·새 브라우저 재로그인에서 확정 착장이 보존됐다. | [부위별 비교](campus-evidence/social-avatar-parts.webp) · [옷장](campus-evidence/social-wardrobe.webp) |
| 통과 | “같이 카페에 갈까요?”와 “좋아요, 같이 가요!”를 반대 방향으로 보내 각 화면에서 같은 메시지 ID 한 건과 말풍선을 확인했다. 말풍선 만료 후 기록이 남았다. 빠른 인사도 해당 광장에 전달됐다. | [데스크톱 채팅](campus-evidence/social-desktop-chat.webp) · [모바일 채팅](campus-evidence/social-mobile-chat.webp) |
| 통과 | 모바일 Chrome 네이티브 조합 이벤트의 Enter(229)에서 중간 전송 0건. 높이 558px 입력 뷰포트에서 전송한 뒤 시트를 닫고 다시 걸었다. 실물 휴대전화의 OS 키보드는 미검증이다. | [모바일 인사](campus-evidence/social-mobile-greeting.webp) · [IME와 전송 버튼 측정](campus-evidence/social-playwright.json) |
| 통과 | Ken을 오프라인으로 만든 뒤 복구했다. 접속 상태가 바뀌고, 복귀 시 열린 메시지 기록과 실제 인원 2명을 중복 없이 복원했다. | [재접속 기록](campus-evidence/social-playwright.json) |

검수에서 발견한 가까운 두 학생의 긴 말풍선 겹침, 짙은 피부색이 치마 끝까지 번지던 마스크, 데스크톱 옷장의 길이, SSE 종료와 퇴장 요청의 순서 경합을 수정했다. 최종 대화 캡처에서 두 말풍선 사이에 4.97 CSS px가 남았고 겹친 면적은 0이었다. 옷장의 8개 부위와 저장 버튼은 데스크톱 한 화면에 함께 표시한다. [수정 후 옷장](campus-evidence/social-wardrobe.webp) · [수정 후 실제 대화](campus-evidence/social-desktop-chat.webp)

## 실행한 개발 검증

최종 광장 재검수는 04:32 KST, 2인 시나리오 재검수는 04:30 KST에 끝났다. 두 브라우저 기록의 오류는 0건이었다. 독립 검수자는 7개 지도 인수 항목과 두 계정 시나리오를 별도로 실행했다. [명령별 결과](campus-evidence/development-checks.json)

| 명령 | 확인 내용 |
| --- | --- |
| `npm run lint`, `npm run type-check`, `npm run build` | ESLint 경고 0건, TypeScript와 Next 빌드 통과. 빌드는 루프백 테스트 인증 설정을 사용했다. |
| `npm test` | 140개 통과. DB를 실제로 닫았다 다시 열어 착장과 메시지의 지속성을 확인했다. 같은 전송 키를 동시에 두 번 보내도 한 행·한 알림이다. 기존 연결 종료 뒤 늦은 퇴장이 새 연결을 닫지 않는다. [광장 DB 테스트](../tests/plaza-room.test.cjs) |
| `node tests/plaza-avatar.browser.cjs` | 부위 마스크·발 접지와 42개 자세 조합을 Chrome으로 렌더링해 검수했다. [검수 그림과 원화](campus-student-art.md) |
| `node tests/plaza-social.browser.cjs`, `node tests/plaza-walk.browser.cjs` | 3005 서버를 켠 채 순서대로 실행한다. 로그인·입장·간격·가림·실시간 이동·모션·채팅·복귀를 검수하고 `docs/campus-evidence/`에 결과를 갱신한다. |
| `node tests/local-student-entry.browser.cjs` | 기존 한 번 클릭 로그인, 한국어 버튼, 예약·학생 홈 복귀, 교사 진입 분리 통과. |
| `node tests/campus-v2.browser.cjs --dev`, `node tests/campus-v2.browser.cjs --rollback` | 별도 로컬 포트에서 기존 학교 화면과 기능 플래그를 껐을 때의 동작 통과. |
| `node tests/campus-v2.browser.cjs` | 인증 fixture를 대상으로 빌드하고 학교 6화면 × 6크기, 로그인·운영자 경로, 운영 환경에서 개발용 맵 404를 두 번 연속 통과했다. |

학교 회귀의 프로덕션 빌드를 재현할 때는 별도 PowerShell 창에서 아래와 같이 실행한다. 테스트가 33850번 웹과 33851번 합성 인증 서버를 자체 실행한다.

```powershell
$env:NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:33851'
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY = 'local-fixture'
$env:NEXT_PUBLIC_SCHOOL_V2 = 'true'
$env:NEXT_PUBLIC_CAMPUS_PREVIEW = 'true'
$env:VERCEL_ENV = 'development'
$env:NEXT_PUBLIC_VERCEL_ENV = 'development'
$env:PAYMENTS_ENABLED = 'false'
$env:PAYMENTS_MODE = 'disabled'
npm run build
node tests/campus-v2.browser.cjs
```

정원 20명의 마지막 좌석에 동시 입장하는 서비스 테스트도 통과했다. 이 검사는 서버·DB 자동화이며, 실제 브라우저 20개가 걷고 채팅할 때의 성능은 미검증이다. 화면 캡처는 터치 에뮬레이션을 포함한 Chrome의 결과다. 운영 배포와 실결제는 진행하지 않았다.

다음 작업은 `cafe` 문턱에서 서버가 방 이동을 승인하도록 연결하고, Hana가 광장의 Ken에게서 사라져 카페의 Mina에게 나타나는 한 경로를 검증하는 것이다.
