# 켄 v2 운영 DB 배포 기록

2026년 11월 30일 18시 46분(KST), GO SSAEM 운영 Supabase 프로젝트 `nwuanuqblzzikhrpwzwd`의 PostgreSQL 17.6에 아래 마이그레이션을 적용했다.

| 운영 장부 버전 | 마이그레이션 |
| --- | --- |
| 0060 | 학생 국기와 프로필 저장 |
| 0061 | 아바타 소유 개체와 옷장 |
| 0062 | 계정의 국가에 따른 기본 국기 |
| 0063 | 공식 구매, 코인 원장, 정가 재판매 |
| 0064 | 소유 개체별 상품 버전과 착장 |
| 0065 | 켄 v2 상품과 영수증 버전 기록 |

배포 전 읽기 전용 SQL로 `auth.users`, 학생 프로필 컬럼과 타입, 기존 교사 워크스페이스 함수를 확인했다. 운영 DB에는 이전 릴리스의 일부 기능만 설치돼 있었고, `account_preferences`와 Supabase 마이그레이션 장부가 없었다. 0060은 0038과 같은 기본 컬럼·권한·행 접근 정책으로 학생 설정 테이블을 만든다. 기존 계정 운영 기능을 나중에 설치해도 이 테이블의 소유자별 저장값이 보존된다. [선택 배포 회귀 테스트](../../../tests/campus-sparse-deployment.test.cjs)

운영 프로젝트에 별도의 CLI 작업 폴더를 연결하고, 그 폴더의 `supabase/migrations`에 저장소의 0060~0065 원본 SQL 여섯 개를 복사했다. `supabase db push --linked --dry-run`에서 여섯 파일을 확인한 뒤 같은 폴더에서 `supabase db push --linked`를 실행했다. 공식 장부 `supabase_migrations.schema_migrations`에 여섯 버전이 기록됐다. 재실행한 dry run은 `upToDate: true`와 빈 마이그레이션 목록을 반환했다. 추후 전체 저장소의 과거 마이그레이션을 배포할 때는 기존 기능의 실제 카탈로그와 장부 이력을 먼저 대조해야 한다.

배포 직후 SQL 및 PostgREST에서 상품 버전 `ken-picnic-v2`, 가격 120코인, 기본 가방 `satchel`, 게임 모듈 `renderer.r2.mjs`와 자산 목록 `integrity.r2.json`을 확인했다. 인증된 학생 역할은 옷장·거래 RPC 실행 권한이 있고, 익명 역할의 거래 권한과 학생 역할의 소유권·잔액 직접 수정 권한은 없다. 개인 설정 조회의 행 정책은 `user_id = auth.uid()`이다.

활성 매물 유일 인덱스, 요청자의 중복 요청 키, 영수증에 구매 버전을 기록하는 트리거와 이전 상품 등록 차단 트리거가 활성 상태였다. 확인 당시 운영 아바타 영수증은 0건이었다. 구매·재판매 동작은 별도 개발 DB에서 검증했다. [거래 검증](trading-postgres.json)
