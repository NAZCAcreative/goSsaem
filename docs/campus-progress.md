# GO SSAEM 캠퍼스 광장

2026-11-30 KST · 개발 브랜치 `feat/campus-plaza-playable` · 기존 캠퍼스 기준 커밋 `06bd6ff`

학생 홈에서 걸어 들어가는 첫 번째 광장이다. 기존 학교 로그인과 학생 프로필을 사용한다. 추가 요청에 따라 같은 광장의 학생이 서로의 위치·옷·동작을 보고 한국어로 채팅할 수 있게 했다. 카페와 교실은 문 앞까지 걸어가는 목적지다.

## 켄 · 봄날의 소풍 도트판

회원이 소유한 소풍 켄에 `ken-picnic-v3`를 적용했다. 첨부 원화를 기준으로 켄의 왼쪽 관자놀이에 매듭 핀, 왼쪽 골반에 가방을 달고 왼손으로 인사하게 그렸다. 가방끈은 오른쪽 어깨에서 가슴을 가로지른다. 광장은 기존 카메라·건물·분수·나무와 발 위치에 따른 가림을 사용한다. [기준 원화와 좌우 표기](campus-evidence/ken-pixel/reference-key.png) · [기존 광장](campus-evidence/ken-pixel/before-plaza.png) · [교체한 광장](campus-evidence/ken-pixel/desktop-plaza.png)

### 로컬에서 걷기

```powershell
node scripts/dev-ken-pixel.cjs
```

학생 홈에서 **로컬 테스트 학생으로 입장**을 누르고 **가상 캠퍼스**를 연다. 이미 로그인했으면 광장으로 바로 들어간다. 이 실행 명령은 로컬 학생에게 처음 발급하는 소풍 켄을 한 번 장착한다. 이후 옷장에서 저장한 착장과 보유 개체는 같은 디스크 DB에서 복원한다. [학생 홈](http://localhost:3005/student) · [광장 바로가기](http://localhost:3005/student/campus/plaza)

### 원화와 재생

방향별 OpenRaster 원본은 Krita 등에서 열 수 있다. 파일마다 대기·걷기·인사·앉기·춤·목례의 여섯 행이 있다. 각 칸은 자체 레이어 그룹으로 열리고 뒤·앞 머리, 눈, 옷, 양쪽 팔과 신발, 가방과 끈을 따로 편집할 수 있다. 좌·우 및 대각선은 각각 별도의 얼굴, 모자 주름, 팔꿈치, 손목과 발 좌표를 갖는다. ZIP의 `frames` 폴더에는 240컷의 개별 투명 PNG가 들어 있다. [방향별 원본·PNG·메타데이터 묶음](campus-evidence/ken-pixel/ken-pixel-art.zip) · [비스듬한 앞모습 원본](../art/ken-picnic-pixel/originals/front-right.ora)

| 동작 | 방향당 | 합계 | 실제 재생 및 모음표 |
| --- | ---: | ---: | --- |
| 대기 | 4 | 32 | 기본 2,850ms, 들숨 560ms, 반눈 85ms, 감은 눈 105ms. [대기표](campus-evidence/ken-pixel/idle-sheet.png) |
| 걷기 | 8 | 64 | 왼발 착지부터 시작한다. 보행 한 주기 620ms를 기준으로 실제 이동 거리만큼 진행한다. 광장에서 여덟 방향 모두 8컷씩 재생됐고, 키보드로 대각선에 들어가고 나오는 순간에도 진행 중이던 보행 프레임이 이어졌다. [8×8 걷기표](campus-evidence/ken-pixel/walk-sheet.png) |
| 손 인사 | 6 | 48 | 친구를 향해 돌아서 팔꿈치와 손바닥을 들고, 손목을 바깥으로 흔든 정점에서 480ms 머문다. [인사표](campus-evidence/ken-pixel/wave-sheet.png) |
| 앉기 | 2 | 16 | 정지 상태에서 앉기와 일어서기를 실행했다. [앉기표](campus-evidence/ken-pixel/sit-sheet.png) |
| 춤 | 6 | 48 | 두 발과 팔을 번갈아 들며 반복한다. [춤표](campus-evidence/ken-pixel/dance-sheet.png) |
| 목례 | 4 | 32 | 고개를 숙인 뒤 다시 일어선다. [목례표](campus-evidence/ken-pixel/bow-sheet.png) |

핵심 144컷과 추가 96컷, 총 240컷이다. 기본 착장은 투명 PNG의 128×128 셀을 사용한다. 발 기준점은 셀 좌상단에서 (64, 126)이다. 개인 착장은 파츠 PNG에서 필요한 조각을 읽고 메타데이터의 원래 위치와 방향별 순서로 겹친다. [투명 아틀라스](../public/campus/avatars/ken-picnic/v3/ken.png) · [의상·헤어 파츠](../public/campus/avatars/ken-picnic/v3/parts.png) · [프레임·시간·발·레이어 메타데이터](../public/campus/avatars/ken-picnic/v3/animation.json)

### 실제 광장 검수

- 데스크톱 1440×900에서 같은 좌표와 기본 줌으로 비교했다. 기존 켄의 키는 95.66 CSS px, 도트 켄은 95.80 CSS px였다. 정지한 도트 켄의 밑창은 바닥 기준점에서 0.71 CSS px 위에 있다. [교체 전 측정](campus-evidence/ken-pixel/before.json) · [브라우저 측정](campus-evidence/ken-pixel/validation.json)
- 학생이 바닥을 클릭해 분수 반대편으로 가고, 친구 앞에 멈춰 방향을 돌리고 손을 흔드는 장면을 Chrome에서 녹화했다. 두 학생 화면에서 인사 6컷을 관찰했고 인사 중 발의 월드 좌표는 고정됐다. [실제 광장 MP4](campus-evidence/ken-pixel/plaza-walk-wave.mp4) · [인사 장면](campus-evidence/ken-pixel/greeting.png) · [두 학생의 이동·프레임 기록](campus-evidence/ken-pixel/motion-trace.json)
- 모바일 390×844 터치와 데스크톱 클릭으로 같은 벚나무의 뒤와 앞을 걸었다. 걷기 모자 꼭대기의 상하 변동은 원본 0px였다. 기본 방향에서 지지발의 착지부터 반대발 착지까지 계산한 잔류 이동은 최대 0.62 월드 px였다. 8방향 인사 정점에서 손과 눈 파츠의 겹침은 0px였다. [모바일 나무 뒤](campus-evidence/ken-pixel/mobile-tree-behind.png) · [모바일 나무 앞](campus-evidence/ken-pixel/mobile-tree-in-front.png) · [데스크톱 나무 뒤](campus-evidence/ken-pixel/desktop-tree-behind.png) · [데스크톱 나무 앞](campus-evidence/ken-pixel/desktop-tree-in-front.png) · [240컷 원본 대조](campus-evidence/ken-pixel/frame-audit.json)
- 같은 개체에서 **봄날의 소풍**과 **바닷가 산책**을 바꿔 입었다. 베레모를 벗고 저장한 뒤 새 모바일 로그인에서 금발을 확인했다. 다시 쓰고 저장한 뒤 새 데스크톱 로그인에서도 복원됐다. 광장·옷장·프로필·친구 화면에서 같은 저장 외형을 읽었다. [모자 벗은 옷장](campus-evidence/ken-pixel/wardrobe-bare.png) · [재로그인한 모바일 광장](campus-evidence/ken-pixel/mobile-bare.png) · [바닷가 산책 착장](campus-evidence/ken-pixel/seaside-outfit.png)
- v2에서 보유하던 개체 ID·소유자·발급 시각·개인 착장·인벤토리·코인과 구매 영수증을 비교했다. 상품의 과거 버전과 영수증은 당시 릴리스를 가리킨다. 현재 소유 개체와 기존 판매 매물은 v3 규칙으로 이관된다. 로컬 프로덕션 빌드의 독립 Next 서버 두 개에서도 Supabase 광장 RPC로 대각선 이동과 인사, 착장 저장 및 재접속을 확인했다. [DB 이관 검증](campus-evidence/ken-pixel/migration.json) · [독립 서버 검증](campus-evidence/ken-pixel/hosted-plaza.json) · [릴리스 SQL](../supabase/migrations/0067_ken_pixel_art.sql)

모바일에서도 바닥 터치로 걷기 8컷, 손 흔들기 버튼으로 인사 6컷을 확인했다. [모바일 인사 장면](campus-evidence/ken-pixel/mobile-wave.png)

전체 자동 테스트 164개와 타입 검사·린트·Next 프로덕션 빌드를 통과했다. 브라우저 저장소를 지우고 로컬 서버까지 재시작한 뒤에도 같은 개체의 개인 가방이 복원됐다. 두 학생이 상점에서 구매·재판매한 뒤 양쪽 잔액, 영수증과 개체 소유자도 대조했다. [서버 재시작 검증](campus-evidence/ken-pixel/restore.json) · [구매·재판매 검증](campus-evidence/ken-pixel/market-browser.json)

픽셀 원본과 아틀라스는 Python과 Pillow로 재생성한다. 마지막 명령은 위의 로컬 서버를 실행한 상태에서 Chrome과 FFmpeg로 광장을 검수하고 영상을 다시 저장한다.

```powershell
python -B art/ken-picnic-pixel/build.py
python -B art/ken-picnic-pixel/verify.py
node tests/ken-pixel-plaza.browser.cjs
```

검수 페이지에서는 광장 녹화와 모음표를 함께 볼 수 있다. PC를 재시작했다면 별도 터미널에서 `python -m http.server 34156 --bind 127.0.0.1 --directory docs/campus-evidence/ken-pixel`로 연다. [영상·원본 검수 페이지](http://127.0.0.1:34156/) · [오프라인 파일](campus-evidence/ken-pixel/index.html)

## 직접 체험

```powershell
npm ci
npm run dev:campus-local
```

의존성이 설치돼 있으면 두 번째 명령만 실행한다. 로컬 웹은 3005, 합성 계정 인증은 33855를 사용한다. 루프백 서버와 로컬 Postgres 호환 DB(PGlite)를 사용하며 외부 키는 필요하지 않다.

1. [학생 홈](http://localhost:3005/student)에서 **Try as a test student**를 선택하면 한 명으로 바로 시작한다. 학생 대시보드의 **Enter campus / 캠퍼스 입장**을 누른다. 로그인한 학생은 [광장 바로가기](http://localhost:3005/student/campus/plaza)로 들어갈 수도 있다.
2. 두 학생으로 체험하려면 일반 창과 시크릿 창 또는 두 브라우저 프로필에서 각각 [학생 로그인](http://localhost:3005/login?role=student)을 연다. Hana는 `hana@campus.invalid`, Ken은 `ken@campus.invalid`이다. 두 계정의 로컬 전용 비밀번호는 `only-for-this-local-fixture`다. 같은 비밀번호를 쓰는 세 번째 계정은 `mina@campus.invalid`다.
3. 두 창에서 **캠퍼스 입장**을 누른다. Hana로 분수 맞은편 바닥을 누르고 Ken의 화면을 본다. **내 아바타**에서 상의와 다른 부위를 바꾼다. **취소**하면 이전 옷으로 돌아가고, **저장하고 입기**를 누르면 Ken에게도 새 옷이 보인다. 동작 막대에서 손 흔들기·인사하기·춤추기를 해 보거나 **앉기**를 눌러 Ken과 나란히 앉는다. **일어서기**를 누르거나 바닥·이동 키로 걸으면 자리에서 일어난다.
4. 데스크톱 오른쪽 채팅창 또는 모바일 하단 **채팅**에서 “같이 카페에 갈까요?”를 보내고 Ken으로 답한다. 말풍선은 말한 학생 머리 위에 5초간 보이고 기록은 채팅에 남는다. 각 창에서 처음 한 번 클릭하거나 탭한 뒤부터 전송음과 수신음을 들을 수 있다. 채팅 제목 옆 스피커로 소리를 켜고 끈다. 데스크톱에서는 광장 왼쪽의 **나의 학교**로 대시보드에 돌아가거나 다른 메뉴를 바로 선택한다. 광장의 집 버튼은 입장했던 학생 홈으로 돌아간다.
5. [두 학생 배치 검수](http://localhost:3005/student/campus/plaza?fitting=1)는 분수 앞에 **검수용** 이름표와 샘플 말풍선을 추가한다. 목록과 접속자 수는 서버에 실제로 연결된 학생만 센다.

## 웹 대시보드 고정 메뉴

[학생 대시보드](http://localhost:3005/student/dashboard)에서 **수업 찾기 → 수업 상세 → 내 수업 → 가상 캠퍼스**를 차례로 연다. 901px 이상에서 학교 헤더와 왼쪽 메뉴는 같은 자리에 있고 오른쪽 내용만 바뀐다. 학교 소식을 누르면 오른쪽 대시보드가 해당 제목까지 스크롤된다. 브라우저 뒤로 가기와 앞으로 가기도 현재 메뉴 표시를 갱신한다. [데스크톱 광장](campus-evidence/workspace-desktop-plaza.webp) · [학교 소식을 선택한 화면](campus-evidence/workspace-1024-news.webp)

| 상태 | 합격 조건 | 실제 브라우저 결과 |
| --- | --- | --- |
| 통과 | 일곱 메뉴와 하위 화면을 열어도 헤더·메뉴가 계속 보인다 | 1440×900에서 24개, 1024×768에서 25개 탐색 상태를 확인했다. 수업·예약 상세, 광장, 학교 소식, 계정 보안, 프로필, 쿠폰함, 학생 채팅에서 기존 메뉴 10개와 현재 위치 강조 표시를 확인했다. [수업 찾기 화면](campus-evidence/workspace-desktop-classes.webp) · [경로별 측정](campus-evidence/workspace-playwright.json) |
| 통과 | 오른쪽 내용 스크롤이 메뉴에 영향을 주지 않는다 | 두 화면에서 휠로 본문을 움직인 동안 왼쪽 메뉴와 브라우저 문서의 이동은 모두 0px였다. 헤더는 y=0, 메뉴 영역은 y=76에 머물렀다. [스크롤 측정](campus-evidence/workspace-playwright.json) |
| 통과 | 메뉴와 지도가 키보드 입력을 구분한다 | 광장의 왼쪽 메뉴에서 방향키를 눌러도 발은 (842, 826)에 머물렀다. 지도로 포커스를 옮겨 같은 키를 누르면 학생이 걸었다. [포커스별 발 위치](campus-evidence/workspace-playwright.json) |
| 통과 | 모바일에서 메뉴를 접고 광장을 걸을 수 있다 | 900↔901px에서 기존 메뉴가 접히고 다시 나타났다. 390×844 터치 에뮬레이션에서는 376px 너비 지도에서 걸어 이동한 뒤 원래 대시보드로 돌아왔다. [모바일 광장](campus-evidence/workspace-mobile-plaza.webp) |

로컬 서버에서 `node tests/school-workspace.browser.cjs`로 재현한다. 독립 검수자가 Chrome에서 49개 탐색 상태를 확인했고 브라우저 오류는 0건이었다. 두 화면에서 계정 메뉴와 알림 패널도 열고 닫았다. 로그인한 학생은 채팅 내역이 비어 있어도 미리보기의 **전체보기**로 들어갈 수 있다. 모바일 실기기와 Safari는 미검증이다. [검수 스크립트](../tests/school-workspace.browser.cjs)

고정 메뉴를 적용한 뒤에도 두 학생의 앉기·대화·효과음 검수 9개 그룹을 통과했다. 지도 이동 검수에서 두 화면의 카페 문턱은 (1234, 653), 교실 문턱은 (705, 455)였고 두 학생 모두 원래 대시보드로 돌아왔다. [동작 검수 기록](campus-evidence/development-checks.json)

대시보드 데이터가 일시적으로 실패했을 때 **다시 확인**을 누르면 현재 주소를 서버에서 새로 읽는다. 프로덕션 빌드에 조회 실패를 7번 주입해 매번 한 번의 클릭으로 완료 수업이 돌아오는 것을 확인했다. 학교 6화면×6크기, 로그인·로그아웃, 기능 플래그를 끈 기존 사이트, 3005번 학생 홈 진입도 검수했다. [개발 검증](campus-evidence/development-checks.json)

직접 접속 시 React가 처음 받은 HTML과 화면을 맞추는 과정에서 본문 첫 요소를 건너뛰는 오류(#418)를 재현했다. 공통 레이아웃에서 본문에 로딩 경계를 둔 뒤 학생 결제·캠퍼스 미리보기·관리자를 각 18번 새 문서로 열었다. 최종 빌드의 54회 모두 페이지 제목이 맞았고 브라우저 오류는 0건이었다. 재현 명령은 `node tests/campus-v2.browser.cjs --repeat-entry`다. [브라우저 검수 코드](../tests/campus-v2.browser.cjs) · [기존 오류 기록](03-build/remote-integration-2026-11-16.md)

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
- 기본 모델, 피부톤, 머리 모양, 머리색, 상의, 하의, 신발, 액세서리를 선택한다. 기본 제공품은 자유롭게 장착한다. 옷장, 프로필 초상화, 접속 목록, 지도에서 동일한 외형 데이터를 사용한다. 대기·걷기·손 흔들기·고개 인사·춤추기·앉기를 구별한다. [외형 규격](../src/lib/campus/plaza-avatar.ts) · [옷장과 초상화](../src/components/campus/PlazaAvatar.tsx)
- 앉은 자세는 같은 광장의 현재 상태로 전송한다. 다른 학생이 새로 들어오면 첫 접속 응답에서 이 자세를 받는다. 같은 서버 메시지 ID로 채팅 기록과 말풍선을 연결하고, 새 메시지가 도착할 때 한 번만 올림음(보냄) 또는 내림음(받음)을 재생한다. 재접속 때 불러온 기록은 조용히 복원된다. 소리 설정은 해당 브라우저에 저장한다. [광장 동기화](../src/components/campus/usePlazaRoom.ts) · [효과음](../src/components/campus/usePlazaChatSound.ts)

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

## 대시보드 메뉴·앉아서 대화하기

로컬 서버에서 `node tests/plaza-seat-sound.browser.cjs`를 실행한다. 2026-11-30 09:53 KST에 아래 네 항목이 모두 통과했다. 독립 검수자가 Chrome에서 Hana는 1440×900 데스크톱, Ken은 390×844 터치 에뮬레이션으로 접속했다. 브라우저 오류는 0건이었다. [검수 코드](../tests/plaza-seat-sound.browser.cjs) · [브라우저 측정값](campus-evidence/seat-sound-playwright.json)

| 항목 | 합격 조건 | 브라우저 증거 |
| --- | --- | --- |
| 웹 대시보드 | 학생 홈의 기존 메뉴 10개가 광장 왼쪽에도 같은 순서로 표시된다. 키보드로 **나의 학교**를 선택해 돌아간다. | [고정 메뉴가 보이는 광장](campus-evidence/workspace-desktop-plaza.webp) · [홈 복귀 검수](campus-evidence/workspace-playwright.json) |
| 앉기와 일어서기 | 두 학생이 같은 지면 좌표에 앉고, 옷을 바꾸거나 메시지를 써도 상대에게 앉은 모습이 보인다. 버튼·클릭·키보드·탭으로 일어난다. | [두 학생의 대화](campus-evidence/seat-desktop.webp) · [착석 원화와 부위별 검수](campus-student-art.md) |
| 말풍선 | 앉은 학생의 이름표와 말풍선을 머리 높이에 맞춘다. 연속해서 같은 문구를 보내도 각각의 메시지 ID로 표시하며 동시에 말한 두 학생의 글도 읽을 수 있다. | [모바일 대화](campus-evidence/seat-mobile.webp) · [두 학생의 말풍선](campus-evidence/seat-desktop.webp) |
| 새 메시지 효과음 | 첫 사용자 조작 후 발신과 수신 때 각 한 번씩 서로 다른 소리가 난다. 음소거·재접속 기록은 무음이며 새로고침해도 설정이 유지된다. | [모바일 채팅의 스피커 제어](campus-evidence/seat-sound-sheet.webp) · [출력 신호 측정](campus-evidence/seat-sound-playwright.json) |

Hana가 앉을 때 발은 (842, 826)에 머물렀다. 머리와 이름표 사이 간격은 데스크톱 1.40px, 모바일 1.74px였다. 두 학생이 동시에 이야기했을 때 말풍선은 4.97px 떨어졌다. 처음 검수에서 모바일 지도 끝의 긴 문장이 잘렸고, 손가락으로 지도를 민 직후의 **내 위치** 탭이 무시됐다. 말풍선을 최신 카메라 좌표로 배치하고 지도 버튼이 첫 탭에 반응하도록 수정했다. 양쪽 가장자리·중앙 복귀·1.23배 확대·430×812 리사이즈에서 문장 전체가 보였고 지도 끝 여백은 7px였다. [오른쪽 가장자리](campus-evidence/seat-mobile.webp) · [왼쪽 가장자리](campus-evidence/seat-mobile-left-edge.webp)

44.1kHz 디지털 출력에서 발신음과 수신음은 각각 약 0.15초, 0.20초였다. 같은 문장을 다시 보내도 두 창에서 각 메시지를 한 번씩 들려줬다. 음소거한 창과 사용자가 아직 조작하지 않은 새 탭, 재접속 때 복구한 대화의 재생 횟수는 0회였다. 실물 휴대전화와 스피커·이어폰의 실제 청취 음량은 미검증이다. [효과음 측정 기록](campus-evidence/seat-sound-playwright.json)

모바일 채팅 시트가 처음 열릴 때 오래된 대화부터 보이던 문제도 수정했다. 검수에서는 58개 메시지를 불러온 뒤 과거 기록으로 3,067px 올라갔다가 시트를 다시 열었다. 최신 메시지 전체가 마지막 줄에 보였고 화면 높이가 844→558→844px로 바뀐 뒤에도 마지막 줄이 보였다. [최종 모바일 채팅 시트](campus-evidence/seat-sound-sheet.webp)

## 실행한 개발 검증

첫 광장 납품의 지도 검수는 04:32 KST, 초기 2인 시나리오는 04:30 KST에 끝났다. 두 브라우저 기록의 오류는 0건이었다. 독립 검수자는 7개 지도 인수 항목과 두 계정 시나리오를 별도로 실행했다. [명령별 결과](campus-evidence/development-checks.json)

| 명령 | 확인 내용 |
| --- | --- |
| `node tests/school-workspace.browser.cjs` | 학생으로 메뉴와 하위 페이지를 왕복하고 새로고침·브라우저 내역·좌우 스크롤·모바일 터치를 검사한다. [고정 메뉴 실측](campus-evidence/workspace-playwright.json) |
| `npm run lint`, `npm run type-check`, `npm run build` | ESLint 경고 0건, TypeScript와 Next 빌드 통과. 빌드는 루프백 테스트 인증 설정을 사용했다. |
| `npm test` | 141개 통과. 앉아 있는 학생의 현재 모습을 새로 접속한 학생이 받고, 일어서도 발 좌표가 일치했다. DB 재시작과 동일 전송 키의 중복 방지도 확인했다. [광장 DB 테스트](../tests/plaza-room.test.cjs) |
| `node tests/plaza-avatar.browser.cjs` | 기존 42개 자세 조합, 여섯 착장의 서기·앉기, 두 모델 각각의 여덟 외형 선택을 실제 Chrome으로 그렸다. 처음 앉기 전 전용 리소스 요청은 0건이었다. [검수 그림과 원화](campus-student-art.md) |
| `node tests/plaza-seat-sound.browser.cjs` | 두 학생의 앉기·말풍선·효과음과 대시보드 메뉴를 데스크톱과 터치 화면에서 검수한다. [최종 검수 기록](campus-evidence/seat-sound-playwright.json) |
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

앉기 추가 후 기존 소셜 시나리오 12개를 09:50 KST에, 지도 회귀를 09:51 KST에 다시 통과했다. 두 화면 모두 카페 (1234, 653)와 교실 (705, 455)에 도착하고 학생 대시보드로 돌아왔다. 두 검수의 브라우저·HTTP 오류는 0건이었다. 같은 검수를 다시 실행할 때 PowerShell에서 `$env:CAMPUS_EVIDENCE_DIR='.tmp/seat-regression'`을 지정하면 이전 캡처를 보존할 수 있다. [최종 개발 검증 기록](campus-evidence/development-checks.json)

다음 작업은 `cafe` 문턱에서 서버가 방 이동을 승인하도록 연결하고, Hana가 광장의 Ken에게서 사라져 카페의 Mina에게 나타나는 한 경로를 검증하는 것이다.

## 운영 분수 광장

학생은 대시보드의 **Enter campus** 또는 `/student/campus/plaza`로 입장한다. 운영 브라우저는 학생 세션으로 Supabase의 `campus_plaza` 함수를 호출한다. 이 함수가 20명 정원, 접속과 퇴장, 위치, 채팅을 관리하고 프로필과 옷장에서 확정된 외형을 읽는다. 학생이 같은 계정으로 탭을 여러 개 열어도 자리는 하나만 차지한다. 연결이 끊긴 세션은 마지막 갱신 후 75초가 지나면 정원에서 빠진다.

운영 모드의 독립 Next 서버 두 개와 별도 Chrome 두 개를 사용해 이동·인사, 채팅, 재접속, 국기·닉네임 변경, 개인 착장 저장과 퇴장을 재현했다. 저장 전 옷장 미리보기는 상대 학생에게 보이지 않았다. [브라우저 검증 기록](campus-evidence/ken-picnic-v2/hosted-plaza.json) · [공유 광장 마이그레이션](../supabase/migrations/0066_hosted_campus_plaza.sql)
