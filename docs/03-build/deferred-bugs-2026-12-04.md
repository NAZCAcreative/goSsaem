# 보류된 버그 목록 (2026-12-04 점검)

## 2026-12-28 재점검

- 운영 장부는 0168까지 기록돼 있다(0067·0068 제외, 아래 P0-0 참고).
- **해결:** P3-1(알림 로드 실패 시 오류 표시, 이전에 수정됨), P3-2(`markRoomRead`가 실패하면 한 번 더 시도), P3-3(장터 라우트가 list/cancel/buy 대상 ID의 UUID 형식을 먼저 검사해 400으로 응답).
- **해결(운영 Auth 설정, 2026-12-28 적용):** P2-3. 비밀번호 변경 재인증을 켜고, 재설정 메일 템플릿을 `token_hash` 링크로 바꾸고, 최소 비밀번호 길이를 12자로, Site URL을 `https://gossaem.com`으로 맞췄다. 임시 계정으로 재설정 링크 → `/reset-password` 이동 → 새 비밀번호 저장까지 확인하고 계정을 지웠다. 이전 값: `supabase/snapshots/auth-config-before-2026-12-28.json`.
- **남음:** P3-4(학생 계정 관리자의 `/admin` 리다이렉트 브라우저 확인).
- **해결(2026-12-28):** 메일 발송 한도. Resend에 `gossaem.com`을 도쿄 리전으로 등록하고 Vercel DNS에 DKIM·SPF·DMARC 레코드를 넣었다. Supabase Auth의 SMTP를 `smtp.resend.com`으로 바꾸고 시간당 한도를 2통에서 30통으로 올렸다. 실제 재설정 메일 한 통이 `delivered`로 기록됐다.
- **알림 메일(2026-12-28):** Vercel에 `RESEND_API_KEY`·`EMAIL_FROM`을 넣고 `APP_ORIGIN`을 `https://gossaem.com`으로 바꿔 `/api/jobs/maintenance`의 알림 메일 발송을 켰다. 켜기 전에 `delivery_outbox`에 쌓여 있던 12월 5~20일분 48건(예약 23, 결제 13, 리마인더 12)은 `skipped`로 표시했다. 그중 35건은 `example.com` 테스트 주소였다. 재설정 메일은 한국어·영어 병기(`supabase/templates/recovery.html`), `www.gossaem.com`은 `gossaem.com`으로 308 이동한다.
- **봇 방지(2026-12-28 적용):** 운영 Supabase Auth의 CAPTCHA(Cloudflare Turnstile)를 켰다. 토큰 없는 비밀번호 로그인·가입·재설정 메일 요청은 `captcha_failed`로 거절된다. 임시 계정으로 토큰 없이 거절, 실제 토큰으로 로그인 성공을 확인했고 운영 `/forgot-password` 폼도 통과했다. 끄려면 Auth 설정의 `security_captcha_enabled`를 `false`로 되돌린다. 운영 DB에 비밀번호로 로그인하는 스크립트·자동 브라우저 테스트는 이제 토큰이 필요하다(서비스 롤의 `generateLink` + `verifyOtp`로 대체). 선생님 앱은 새 빌드부터 보안 확인을 거친다.

2026-12-04에 코드 전체를 점검한 결과다. 고친 항목은 맨 아래에 정리했다. 위쪽은 정책 결정이 필요하거나 범위가 커서 보류한 버그다.

중요도 기준
- **P0 즉시**: 돈·권한·개인정보 문제. 운영 중 바로 악용되거나 손실이 날 수 있다.
- **P1 높음**: 사용자나 선생님에게 실제 피해가 생기거나, 사용자가 해결할 수 없는 상태에 갇힌다.
- **P2 보통**: 부정 사용이나 혼란을 낳지만 피해가 제한적이다.
- **P3 낮음**: 오류 표시나 UX 문제.

---

## P0 — 운영 반영 대기 (코드 수정 완료, DB 미적용)

### P0-0. 운영 DB 반영 현황
- **2026-12-06 적용 완료:** 0078(아래 P1-1·P1-2·P1-3·P2-1·P2-2 수정). P1-1은 정산된 수업의 출석↔결석 변경을 막는 쪽으로, P1-2는 자동 환불 시 쿠폰을 쓰지 않는 쪽으로 정했다(관리자 수동 환불은 기존대로 복구하지 않음). P1-3은 본인·수업/채팅/후기 상대·관리자·공개 선생님과 그 후기 작성자만 보이게 하고 비로그인에는 공개 컬럼만 허용했다. P2-1은 걷기 속도의 2배+여유를 넘는 이동을 거부한다. 회귀 테스트: `tests/deferred-fixes-db.test.cjs`.
- **2026-12-06 적용 완료:** 0077(임시 테스트 결제 `test_mock_checkout`, 무료 예약의 "₩0 결제 완료"·"결제 대기" 알림 제거). 롤백 시험 실행 후 한 트랜잭션으로 적용하고 장부에 기록했다. 테스트 결제 버튼은 프론트 배포 후에 보인다.
- **2026-12-05 적용 완료:** 0019, 0036~0052, 0068, 0074~0076. 운영 장부 기준 미적용 마이그레이션은 없다(0067·0073은 장부 없이 적용돼 있다).
  - 적용 방법: Management API로 한 트랜잭션에 실행했다. 먼저 같은 SQL을 `rollback`으로 끝내는 시험 실행으로 통과를 확인했다.
  - 원본과 다르게 한 점: `create function`을 `create or replace`로 바꿨다. 운영에 이미 있던 더 최신 함수 4개(`my_teacher_metrics`, `my_account_restriction`, `my_teacher_preparation`, `public_teacher_languages`)는 적용 뒤 기존 정의로 되돌렸다. 설치된 스키마에 맞춰 동작하는 0056과 0072는 끝에 다시 실행했다.
  - 적용 전후 비교: 기존 테이블의 권한·컬럼 권한이 줄거나 늘지 않았고(새 컬럼 제외), 공개 수업 3건·프로필 13건·수업 회차 3건이 그대로다. 0040·0051이 의도한 대로 `teacher_profiles_select_all`, `teacher_lessons_select`, `reviews_select_all` 정책은 새 정책으로 바뀌었다.
  - 적용 전 스키마(함수 정의·정책·트리거·권한): `supabase/snapshots/prod-before-2026-12-05.json`
  - 0076: 학생 신청형 수업에서 결제하지 않은 예약의 빈 회차를 취소해 시간을 다시 열고, 무료 체험 시간을 다시 고르면 본인의 미완료 체험 예약을 대체한다.
  - 아래 2026-12-04 항목의 "미적용" 설명은 이 적용 이전 상태다.
- **2026-12-04 적용 완료:** 0069, 0070, 0071, 0072
  - 운영 프로젝트: `nwuanuqblzzikhrpwzwd`
  - 적용 방법: Management API로 파일을 하나씩 실행하고, `supabase_migrations.schema_migrations`에 기록했다.
  - 적용 후 운영 확인 결과:
    - 익명 사용자와 로그인 사용자 모두 `coupons.code`를 읽을 수 없다.
    - `user_coupons` 직접 INSERT 권한이 없고, `register_coupon`은 로그인 사용자만 실행할 수 있다.
    - `admin_is_authorized`가 `email_confirmed_at`을 확인한다.
    - `equip_student_avatar`에 스타터 외형 검증이 들어갔다. 백필된 스타터 인벤토리는 42행이다.
    - `run_weekly_settlement`가 미정산 과거분을 포함한다. 운영에는 `payment_environment` 컬럼이 없어서 live 필터 없이 생성됐다.
- **미적용: 0068(결제 확정 되돌림).** 운영에 `checkout_orders`와 `begin_payment_confirmation`이 없다. 유료 결제 마이그레이션(0039 이후)을 운영에 배포할 때 함께 적용한다.
- **미적용: 0067(켄 픽셀 아트).** 이번 점검과 무관한 기능 작업이다. 운영 장부 기준으로 아직 배포 전이다.
- **주의(장부):** 장부에 0067과 0068이 비어 있으므로 `supabase db push --linked`를 쓰면 미배포 마이그레이션 전체가 함께 올라간다. 이전처럼 필요한 파일만 따로 적용한다.
- **할 일(프론트 배포):** 0069 이후 쿠폰 등록은 `register_coupon` RPC로만 된다. 현재 운영 웹은 예전처럼 직접 INSERT하므로 쿠폰 등록이 실패한다. 운영 쿠폰이 0건이라 지금 영향은 없다. **쿠폰을 만들기 전에 이번 코드 수정을 Vercel에 배포한다.**
- **할 일(대시보드 설정):** Auth → Email Templates에서 비밀번호 재설정 링크를 아래 형식으로 바꾼다. 그래야 다른 기기에서 연 재설정 링크가 동작한다. 콜백 라우트는 이미 지원한다.
  `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password`

---

## P1 — 높음

### P1-1. 정산이 끝난 수업을 결석으로 바꿔도 정산이 되돌아가지 않는다
- 위치: `supabase/migrations/0014_preferences_maintenance.sql:46-58` (`guard_attendance_write`)
- 내용:
  - 이미 `completed` 상태이고 주간 정산에 포함된 수업도, 선생님이 출석을 결석/노쇼로 바꿀 수 있다.
  - 바꾸면 예약 상태는 `no_show`가 되지만 `settlements.net_amount`는 그대로 남는다.
- 피해:
  - 선생님은 노쇼 수업의 금액을 출금할 수 있다.
  - 학생 환불은 `admin_prepare_refund`에서 "Settlement reversal required before refund"로 막힌다(`0039:139`). 정산을 되돌리는 기능은 없다.
- 결정할 것: 정산이 끝난 뒤의 출석 변경을 막을지, 아니면 다음 정산에서 차감하는 음수 조정 항목을 만들지.

### P1-2. 시스템이 자동 환불한 결제도 쿠폰을 사용 처리한다
- 위치: `supabase/migrations/0039_payment_orders.sql:106` (`record_provider_payment`의 `DONE` 처리)
- 내용:
  - 결제가 승인됐지만 예약이 만료됐거나 정원이 찬 경우, 주문은 `refund_pending`이 되고 결제는 자동으로 취소된다.
  - 그런데 쿠폰은 `used`로 처리된다. `CANCELED` 처리 쪽에서도 쿠폰을 복구하지 않는다.
- 피해: 학생 잘못이 아닌 시스템 사유로 환불됐는데 쿠폰을 잃는다.
- 수정 방향: `can_confirm=false`이면 쿠폰을 `used`로 바꾸지 않거나, `CANCELED` 처리에서 `available`로 되돌린다. 단, 관리자가 수동 환불한 경우에도 복구할지는 정책으로 정해야 한다.

### P1-3. 로그인 없이 모든 사용자의 프로필 전체 컬럼을 읽을 수 있다
- 위치: `supabase/migrations/0001_init.sql:424` (`profiles_select_all ... using (true)`)
- 내용: 익명 사용자도 전체 회원 목록과 각 회원의 아래 정보를 조회할 수 있다.
  - `native_language`, `korean_level`, `oauth_role_pending`, `avatar_url`, `display_flag`
- 피해: 개인정보 노출. 전체 회원 목록을 그대로 가져갈 수 있다.
- 수정 방향: 익명 사용자에게는 공개 선생님 프로필에 필요한 컬럼만 허용한다(컬럼 단위 권한 또는 공개용 view). 공개 선생님 페이지, 검색, 리뷰 화면에 영향이 있으니 화면별로 회귀 확인이 필요하다.

---

## P2 — 보통

### P2-1. 광장에서 클라이언트를 조작하면 아바타가 순간이동할 수 있다
- 위치: `supabase/migrations/0067_ken_pixel_art.sql:119-133`, `src/lib/campus/plaza-server.ts:103-111`
- 내용:
  - 서버는 새 위치가 맵 안이고 걸을 수 있는 곳인지, 시퀀스 번호가 커졌는지만 확인한다.
  - 직전 위치에서 경과 시간 대비 이동 거리는 확인하지 않는다. 그래서 분수나 건물도 통과할 수 있다.
- 수정 방향: 직전 위치와 `seen_at` 기준으로 "최대 속도 × 경과 시간 + 여유"를 넘는 이동은 거부한다.

### P2-2. 메시지를 보낸 사람이 자기 메시지를 '읽음'으로 표시할 수 있다
- 위치: `supabase/migrations/0001_init.sql:513` (`chat_messages_update`), `0013:7` (`grant update(read_at)`)
- 내용: 채팅방 참여자는 상대가 보낸 메시지뿐 아니라 자기가 보낸 메시지의 `read_at`도 바꿀 수 있다.
- 피해: 상대방의 안 읽은 메시지 수가 실제보다 적게 표시된다.
- 수정 방향: UPDATE 정책에 `sender_id <> auth.uid()` 조건을 추가한다.

### P2-3. 이전 비밀번호 확인 없이 비밀번호를 바꿀 수 있다
- 위치: `src/components/features/auth/RecoveryForm.tsx:33-35`
- 내용:
  - `/reset-password`는 로그인한 세션만 있으면 열린다. 재설정 링크로 들어왔는지는 확인하지 않는다.
  - 비밀번호를 바꾸면 모든 기기에서 로그아웃된다.
- 피해: 잠깐 열려 있던 브라우저를 쓴 다른 사람이 비밀번호를 바꿔 원래 주인을 내쫓을 수 있다.
- 수정 방향: Supabase Auth의 "Secure password change"를 켠다. 또는 콜백에서 recovery 진입 여부를 짧은 수명의 쿠키로 표시하고, 재설정 화면에서 그 쿠키를 확인한다.

---

## P3 — 낮음

### P3-1. 알림을 불러오지 못하면 "알림 없음"으로 표시된다
- 위치: `src/components/shared/NotificationLayer.tsx:131-139`
- 내용: `listNotifications(...).catch(() => {})`가 오류를 무시한다. 네트워크나 권한 오류가 나도 빈 목록이 보이고, 오류 안내나 재시도 버튼이 없다.

### P3-2. 채팅 읽음 처리 실패를 무시한다
- 위치: `src/lib/queries/chat.ts:166-174` (`markRoomRead`)
- 내용: Supabase `error`를 확인하지 않는다. 읽음 처리가 실패해도 알리지 않아서 안 읽은 메시지 배지가 남는다.

### P3-3. 잘못된 형식의 거래 대상 ID에 "다시 시도" 안내만 반복된다
- 위치:
  - `supabase/migrations/0063_avatar_trading.sql:137,150`: `p_target::uuid` 형 변환에서 22P02 오류가 난다.
  - `src/app/api/campus/market/route.ts:45-46`: 22P02를 처리하지 않아 503으로 응답한다.
- 내용: 상점 화면이 "같은 버튼으로 다시 시도해 주세요"를 계속 보여주지만, 몇 번을 눌러도 성공하지 않는다. 데이터가 손상되지는 않는다.
- 수정 방향: 라우트에서 list/buy/cancel 요청의 대상 ID가 UUID 형식인지 먼저 검사한다.

### P3-4. 선생님 계정이 아닌 관리자의 `/admin` 리다이렉트도 확인하기
- `src/lib/auth-redirect.ts`의 선생님 경로는 이번에 고쳤다. 학생 계정 관리자는 `roleAuthNext`를 거쳐 `/admin`으로 가야 하는데, 실제 브라우저로는 확인하지 않았다.

---

## 이번에 고친 항목 (참고)

| 중요도 | 내용 | 파일 |
|---|---|---|
| P0 | 쿠폰 코드가 모두 노출되고, 코드를 몰라도 쿠폰을 등록할 수 있음 | `0069_coupon_code_secrecy.sql`, `src/lib/queries/coupons.ts` |
| P0 | 결제가 거절되면 주문이 `confirming`에 갇힘. 가짜 결제키로 자리를 무기한 점유 가능 | `0068_payment_confirmation_release.sql`, `src/app/api/payments/confirm/route.ts`, `src/lib/server/payments.ts` |
| P0 | 관리자 권한을 이메일 인증 없이 이메일 주소만으로 부여 | `0070_admin_email_confirmed.sql` |
| P1 | 결제 조회 결과가 승인 전 상태여도 승인 요청을 건너뜀 | `src/app/api/payments/confirm/route.ts` |
| P1 | 정산 배치가 돈 뒤에 출석을 입력하면 수업료가 영영 정산되지 않음 | `0072_settlement_catch_up.sql` |
| P1 | 유료 액세서리(가방, 사첼)를 구매 없이 착용 가능 | `0071_starter_outfit_ownership.sql` |
| P1 | 한글 입력 중 Enter를 치면 채팅 메시지가 두 번 전송됨 | 학생·선생님 `chat/[id]/page.tsx` |
| P2 | 다른 기기에서 연 비밀번호 재설정 링크가 실패함 | `src/app/auth/callback/route.ts` (메일 템플릿 변경 필요, P0-0 참고) |
| P3 | 선생님 계정을 쓰는 관리자가 `/admin`으로 돌아가지 못함 | `src/lib/auth-redirect.ts` |
