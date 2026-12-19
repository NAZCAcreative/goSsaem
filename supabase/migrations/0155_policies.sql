begin;
-- The site's terms and policies, kept by the administrators instead of in the code: each document (terms of service,
-- privacy policy, refunds, consents asked at sign-up, …) has numbered versions. One version at most is a draft being
-- written; publishing it gives it the day it takes effect, and the public page shows the newest version in effect.
-- Earlier versions stay, so what a member agreed to on a given day can always be shown.
create table public.policy_documents (
  slug text primary key check (slug ~ '^[a-z][a-z0-9-]{1,39}$'),
  category text not null check (category in ('service','privacy','payment','teacher','community','consent')),
  title text not null check (length(btrim(title)) between 1 and 120),
  title_en text not null default '' check (length(title_en) <= 160),
  -- required / optional: a consent asked of the member; notice: a document that is shown, not agreed to.
  consent text not null default 'notice' check (consent in ('required','optional','notice')),
  audience text not null default 'all' check (audience in ('all','student','teacher')),
  purpose text not null default '' check (length(purpose) <= 600),
  sort integer not null default 1000,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.policy_versions (
  id uuid primary key default gen_random_uuid(),
  slug text not null references public.policy_documents(slug) on delete cascade,
  version integer not null check (version >= 1),
  -- [{h, b, h_en, b_en}]: a heading and its text, in Korean and (when written) in English.
  sections jsonb not null check (jsonb_typeof(sections) = 'array' and pg_column_size(sections) < 200000),
  status text not null default 'draft' check (status in ('draft','published')),
  effective_on date,
  change_note text not null default '' check (length(change_note) <= 600),
  published_at timestamptz,
  published_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null,
  unique (slug, version),
  check ((status = 'published') = (effective_on is not null))
);
create unique index policy_versions_one_draft on public.policy_versions(slug) where status = 'draft';
alter table public.policy_documents enable row level security;
alter table public.policy_versions enable row level security;
revoke all on table public.policy_documents, public.policy_versions from public, anon, authenticated;

insert into public.policy_documents(slug,category,title,title_en,consent,audience,purpose,sort) values
  ('terms','service','이용약관','Terms of Service','required','all','서비스 이용 계약의 기본 문서입니다. 회원 가입 시 동의를 받습니다.',10),
  ('intermediary','service','통신판매중개자 고지','Marketplace Intermediary Notice','notice','all','GoSsaem은 수업의 당사자가 아니라 쌤과 학생을 잇는 중개자라는 점을 알립니다(전자상거래법상 중개자 고지).',20),
  ('youth','service','미성년자 이용 및 청소년 보호 정책','Minors and Youth Protection','notice','all','미성년 회원의 가입·결제 조건과 보호 조치를 정합니다. 만 14세 미만은 법정대리인 동의가 필요합니다.',30),
  ('privacy','privacy','개인정보처리방침','Privacy Policy','notice','all','개인정보 보호법에 따라 반드시 공개해야 하는 문서입니다.',40),
  ('overseas','privacy','개인정보 국외 이전 안내','Overseas Transfer of Personal Data','notice','all','서버·결제·화상 인프라가 해외에 있어 개인정보가 국외로 이전됩니다. 이전받는 자, 국가, 항목, 목적, 보유 기간을 알려야 합니다.',50),
  ('entrust','privacy','개인정보 처리위탁 및 제3자 제공 안내','Processors and Third-Party Sharing','notice','all','결제 대행사 등에 개인정보 처리를 맡기거나, 예약 시 쌤에게 학생 정보를 제공하는 내용을 알립니다.',60),
  ('cookies','privacy','쿠키 및 접속 기록 안내','Cookies and Access Records','notice','all','로그인 유지와 접속 현황 집계에 쓰는 쿠키·기록을 알립니다. 해외 회원(유럽 등)에게 특히 필요합니다.',70),
  ('refunds','payment','취소·환불 안내','Cancellation and Refunds','notice','all','결제 전에 반드시 고지해야 하는 취소·환불 기준입니다. 관리자 사이트 설정의 환불 규칙과 내용이 같아야 합니다.',80),
  ('payment','payment','결제 서비스 이용약관','Payment Terms','required','student','유료 결제에 적용되는 조건(결제 수단, 통화, 쿠폰, 영수증)을 정합니다.',90),
  ('teachers','teacher','쌤 운영·정산 안내','Teacher Operations and Payouts','notice','teacher','쌤이 수업을 운영하고 정산받는 기준을 안내합니다.',100),
  ('teacher-terms','teacher','쌤 이용약관','Teacher Agreement','required','teacher','쌤과 회사 사이의 계약 조건(수수료, 자격 심사, 계약 해지, 세금)을 정합니다. 쌤 지원 시 동의를 받습니다.',110),
  ('community','community','커뮤니티·신고 안내','Community and Reporting','notice','all','회원 사이의 금지 행위와 신고·제재 절차를 정합니다.',120),
  ('video','community','화상 수업 및 녹화 정책','Video Lessons and Recording','notice','all','화상 수업에서의 촬영·녹화·캡처 금지와 초상권 보호 기준을 정합니다.',130),
  ('copyright','community','수업 자료·저작권 정책','Lesson Materials and Copyright','notice','all','쌤이 올리는 수업 자료와 학생 게시물의 저작권, 침해 신고 절차를 정합니다.',140),
  ('reviews','community','후기 운영 정책','Review Policy','notice','all','후기의 작성 자격, 게시 중단 기준을 정합니다(표시광고법상 후기 조작 금지).',150),
  ('consent-privacy','consent','개인정보 수집·이용 동의','Consent to Collection and Use of Personal Data','required','all','가입 시 받는 필수 동의입니다. 수집 항목, 목적, 보유 기간을 표로 간결하게 알립니다.',160),
  ('consent-age','consent','만 14세 이상 확인','Confirmation of Age (14 or Older)','required','all','만 14세 미만 아동의 개인정보는 법정대리인 동의가 필요하므로, 가입 시 연령을 확인받습니다.',170),
  ('consent-marketing','consent','마케팅 정보 수신 동의','Consent to Marketing Messages','optional','all','이벤트·할인 안내를 이메일·알림으로 보내려면 별도의 선택 동의가 필요합니다(정보통신망법).',180);
insert into public.policy_versions(slug,version,sections,status,effective_on,published_at,change_note) values
  ('terms',1,'[{"h": "서비스 범위", "b": "GoSsaem은 한국어 쌤 검색, 수업 예약과 참여, 회원 간 소통 기능을 제공합니다. 상품별 수업 조건은 예약 전에 확인해야 합니다."}, {"h": "회원의 책임", "b": "정확한 계정 정보를 사용하고 다른 회원의 계정·자료·수업 링크를 무단 사용하거나 공유하지 않아야 합니다."}, {"h": "거래와 문제 처리", "b": "예약 확정 여부는 내 예약에서 확인합니다. 취소·변경·환불과 수업 분쟁은 해당 정책과 고객센터를 통해 처리합니다."}]'::jsonb,'published',date '2026-11-16',now(),'기존 안내 문서를 옮김'),
  ('intermediary',1,'[{"h": "중개자의 지위", "b": "[확정 필요] GoSsaem은 통신판매중개자이며 수업 계약의 당사자는 쌤과 학생입니다. 수업의 내용·품질에 대한 책임은 수업을 개설한 쌤에게 있습니다."}, {"h": "회사가 책임지는 범위", "b": "[확정 필요] 결제 대금의 보관·정산, 예약 시스템 운영, 분쟁 접수와 조정 지원 등 회사가 직접 제공하는 부분을 적습니다."}, {"h": "사업자 정보", "b": "[확정 필요] 상호, 대표자, 사업자등록번호, 통신판매업 신고번호, 주소, 연락처를 적습니다."}]'::jsonb,'draft',null,null,'작성할 항목의 뼈대'),
  ('youth',1,'[{"h": "가입 연령", "b": "[확정 필요] 만 14세 미만의 가입 허용 여부와, 허용하는 경우 법정대리인 동의를 받는 방법을 적습니다."}, {"h": "미성년자의 결제", "b": "[확정 필요] 미성년자가 법정대리인 동의 없이 결제한 경우 취소할 수 있다는 점과 절차를 적습니다."}, {"h": "보호 조치", "b": "[확정 필요] 미성년 학생과의 1:1 수업·채팅에서 지켜야 할 기준, 신고 방법, 위반 시 조치를 적습니다."}]'::jsonb,'draft',null,null,'작성할 항목의 뼈대'),
  ('privacy',1,'[{"h": "처리하는 정보", "b": "가입·인증 정보, 이름·프로필, 수업·예약·결제 기록, 채팅·문의 내용 등 서비스 제공에 필요한 정보를 처리합니다."}, {"h": "접근과 보호", "b": "수업·예약·문의 정보는 업무상 필요한 회원과 운영자에게 제한합니다. 결제 카드 정보는 결제사에서 처리하며 서비스가 카드 번호를 직접 입력받아 저장하지 않습니다."}, {"h": "권리 행사", "b": "계정 화면에서 정보 수정과 탈퇴 요청을 할 수 있습니다. 거래·분쟁 등 보관 의무가 있는 정보는 삭제 대상과 구분해 처리합니다."}]'::jsonb,'published',date '2026-11-16',now(),'기존 안내 문서를 옮김'),
  ('overseas',1,'[{"h": "이전받는 자와 국가", "b": "[확정 필요] 데이터베이스·인증(Supabase), 웹 호스팅(Vercel), 화상 연결 중계(Cloudflare) 등 실제 이용 중인 업체와 서버가 있는 국가를 적습니다."}, {"h": "이전 항목과 목적", "b": "[확정 필요] 이전되는 개인정보 항목과 이용 목적, 이전 시점과 방법을 적습니다."}, {"h": "보유 기간과 거부 방법", "b": "[확정 필요] 보유·이용 기간과, 이전을 거부하는 방법 및 거부 시 서비스 이용에 생기는 제한을 적습니다."}]'::jsonb,'draft',null,null,'작성할 항목의 뼈대'),
  ('entrust',1,'[{"h": "처리위탁", "b": "[확정 필요] 수탁자(예: 결제 대행사)와 위탁하는 업무 내용을 적습니다."}, {"h": "제3자 제공", "b": "[확정 필요] 예약이 확정되면 쌤에게 제공되는 학생 정보(이름, 한국어 수준 등)와 제공 목적, 보유 기간을 적습니다."}, {"h": "동의 거부", "b": "[확정 필요] 제공에 동의하지 않을 권리와 그 경우 예약을 할 수 없다는 점을 적습니다."}]'::jsonb,'draft',null,null,'작성할 항목의 뼈대'),
  ('cookies',1,'[{"h": "사용하는 쿠키", "b": "[확정 필요] 로그인 유지, 언어 설정 등 서비스에 꼭 필요한 쿠키와 그 밖의 쿠키를 구분해 적습니다."}, {"h": "접속 기록", "b": "[확정 필요] 접속 시각, 오류 기록 등 자동으로 수집되는 정보와 보관 기간을 적습니다."}, {"h": "거부 방법", "b": "[확정 필요] 브라우저에서 쿠키를 거부하는 방법과 그 경우의 제한을 적습니다."}]'::jsonb,'draft',null,null,'작성할 항목의 뼈대'),
  ('refunds',1,'[{"h": "결제 전 예약", "b": "결제 대기 예약은 예약 상세에서 취소할 수 있습니다. 대기 시간이 만료되면 좌석이 해제됩니다."}, {"h": "확정된 예약", "b": "예약 상세에서 취소·일정 변경을 요청해주세요. 요청 접수만으로 취소나 환불이 확정되지는 않으며, 처리 결과를 확인해야 합니다."}, {"h": "수업 문제", "b": "쌤 취소·미참여·접속 장애 등 문제가 발생하면 예약 번호와 발생 상황을 접수해주세요. 환불 금액과 처리 기준은 정식 정책 확정 후 안내합니다."}]'::jsonb,'published',date '2026-11-16',now(),'기존 안내 문서를 옮김'),
  ('payment',1,'[{"h": "결제 수단과 통화", "b": "[확정 필요] 결제는 원화(KRW)로 이루어지며 화면의 달러 금액은 참고용이라는 점, 이용 가능한 결제 수단을 적습니다."}, {"h": "쿠폰과 할인", "b": "[확정 필요] 쿠폰의 사용 조건, 유효 기간, 환불 시 쿠폰 처리 방법을 적습니다."}, {"h": "결제 오류와 이의 제기", "b": "[확정 필요] 중복 결제·오류 결제의 처리 절차와 문의처를 적습니다."}]'::jsonb,'draft',null,null,'작성할 항목의 뼈대'),
  ('teachers',1,'[{"h": "프로필과 수업", "b": "실제 본인의 정보와 제공 가능한 수업을 등록하고, 수업 자료 사용 권한을 확보해야 합니다."}, {"h": "출석과 수업 완료", "b": "수업 회차별 출석을 기록합니다. 결석은 정정할 수 있으며, 수업 종료와 기록을 기준으로 완료 상태가 반영됩니다."}, {"h": "정산과 지급", "b": "정산 적립은 실제 은행 송금 완료와 다릅니다. 수수료·지급 주기·환불 차감 기준은 별도 확정된 계약과 안내를 따릅니다."}]'::jsonb,'published',date '2026-11-16',now(),'기존 안내 문서를 옮김'),
  ('teacher-terms',1,'[{"h": "쌤의 지위", "b": "[확정 필요] 쌤은 회사의 근로자가 아닌 독립된 수업 제공자라는 점과, 자격 심사·승인 절차를 적습니다."}, {"h": "수수료와 정산", "b": "[확정 필요] 플랫폼 수수료율, 정산 주기, 출금 조건, 환불 시 차감 기준을 적습니다. 관리자 사이트 설정의 수수료와 같아야 합니다."}, {"h": "세금", "b": "[확정 필요] 원천징수 여부, 해외 거주 쌤의 세금 처리 등 세무 책임의 구분을 적습니다."}, {"h": "금지 행위와 계약 해지", "b": "[확정 필요] 플랫폼 밖 직거래 유도, 허위 경력, 무단 결강 등 금지 행위와 승인 취소·계약 해지 사유를 적습니다."}]'::jsonb,'draft',null,null,'작성할 항목의 뼈대'),
  ('community',1,'[{"h": "금지 행위", "b": "사칭, 허위 경력·후기, 괴롭힘, 차별·위협, 불법 자료 공유, 결제·쿠폰 악용을 금지합니다."}, {"h": "신고", "b": "고객센터에서 대상과 발생 시간·내용을 구체적으로 접수해주세요. 개인정보나 민감한 자료는 필요한 범위에서만 제출해주세요."}, {"h": "처리", "b": "운영자는 신고 사실을 확인하고 필요한 이용 제한과 후속 조치를 안내합니다. 처리 결과에 대한 문의도 고객센터에서 접수할 수 있습니다."}]'::jsonb,'published',date '2026-11-16',now(),'기존 안내 문서를 옮김'),
  ('video',1,'[{"h": "녹화와 캡처", "b": "[확정 필요] 상대방 동의 없는 녹화·녹음·화면 캡처와 그 공유를 금지한다는 점을 적습니다."}, {"h": "회사의 기록", "b": "[확정 필요] 회사가 수업 영상·음성을 저장하는지 여부와, 저장하는 기록(접속 시각, 출석 등)을 적습니다."}, {"h": "위반 시 조치", "b": "[확정 필요] 위반 신고 방법과 이용 제한 등 조치를 적습니다."}]'::jsonb,'draft',null,null,'작성할 항목의 뼈대'),
  ('copyright',1,'[{"h": "자료의 권리", "b": "[확정 필요] 수업 자료의 저작권은 만든 사람에게 있으며, 학생은 개인 학습 목적으로만 쓸 수 있다는 점을 적습니다."}, {"h": "타인의 저작물", "b": "[확정 필요] 교재·영상·음악 등 타인의 저작물을 올릴 때 지켜야 할 기준을 적습니다."}, {"h": "침해 신고", "b": "[확정 필요] 저작권 침해 신고 방법과 게시 중단 절차를 적습니다."}]'::jsonb,'draft',null,null,'작성할 항목의 뼈대'),
  ('reviews',1,'[{"h": "작성 자격", "b": "[확정 필요] 실제로 수업을 들은 학생만 후기를 쓸 수 있다는 점을 적습니다."}, {"h": "게시 기준", "b": "[확정 필요] 허위·대가성 후기, 욕설·개인정보가 담긴 후기는 가려질 수 있다는 점과 기준을 적습니다."}, {"h": "이의 제기", "b": "[확정 필요] 쌤의 답변, 후기 신고와 이의 제기 절차를 적습니다."}]'::jsonb,'draft',null,null,'작성할 항목의 뼈대'),
  ('consent-privacy',1,'[{"h": "수집 항목", "b": "[확정 필요] 필수 항목(이메일, 이름 등)과 선택 항목(관심사, 프로필 등)을 구분해 적습니다."}, {"h": "이용 목적", "b": "[확정 필요] 회원 관리, 예약·결제 처리, 수업 제공, 고객 응대 등 목적을 적습니다."}, {"h": "보유 기간", "b": "[확정 필요] 탈퇴 시까지 보유하며, 법령상 보관 의무가 있는 거래 기록의 보관 기간을 적습니다."}, {"h": "동의 거부", "b": "[확정 필요] 동의를 거부할 수 있으며 그 경우 가입할 수 없다는 점을 적습니다."}]'::jsonb,'draft',null,null,'작성할 항목의 뼈대'),
  ('consent-age',1,'[{"h": "확인 내용", "b": "[확정 필요] 본인이 만 14세 이상임을 확인한다는 문구를 적습니다."}]'::jsonb,'draft',null,null,'작성할 항목의 뼈대'),
  ('consent-marketing',1,'[{"h": "보내는 내용", "b": "[확정 필요] 할인 쿠폰, 새 수업 안내 등 보내는 정보의 종류와 수단(이메일, 앱 알림)을 적습니다."}, {"h": "철회", "b": "[확정 필요] 언제든 수신을 거부할 수 있으며 그 방법을 적습니다. 동의하지 않아도 서비스를 이용할 수 있습니다."}]'::jsonb,'draft',null,null,'작성할 항목의 뼈대');

-- The version of a document in effect today (Korean calendar): the newest published one whose day has come.
create function public.policy_current(p_slug text) returns public.policy_versions language sql stable security definer set search_path='' as $$
  select v.* from public.policy_versions v where v.slug = p_slug and v.status = 'published' and v.effective_on <= (now() at time zone 'Asia/Seoul')::date
  order by v.version desc limit 1
$$;
revoke all on function public.policy_current(text) from public, anon, authenticated;

-- For everyone: one document as it is in effect, and the day a newer version takes effect when one is announced.
create function public.public_policy(p_slug text) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('slug', d.slug, 'category', d.category, 'title', d.title, 'titleEn', d.title_en, 'consent', d.consent,
      'version', c.version, 'effectiveOn', c.effective_on, 'sections', c.sections,
      'next', (select jsonb_build_object('version', n.version, 'effectiveOn', n.effective_on, 'sections', n.sections, 'note', n.change_note) from public.policy_versions n
               where n.slug = d.slug and n.status = 'published' and n.version > c.version order by n.version desc limit 1),
      'history', (select coalesce(jsonb_agg(jsonb_build_object('version', h.version, 'effectiveOn', h.effective_on, 'note', h.change_note) order by h.version desc), '[]'::jsonb)
                  from public.policy_versions h where h.slug = d.slug and h.status = 'published'))
  from public.policy_documents d, public.policy_current(d.slug) c where d.slug = p_slug and not d.archived and c.id is not null
$$;
-- For everyone: the documents that are in effect, to list them.
create function public.public_policies() returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', d.slug, 'category', d.category, 'title', d.title, 'titleEn', d.title_en, 'consent', d.consent, 'audience', d.audience,
      'version', (public.policy_current(d.slug)).version, 'effectiveOn', (public.policy_current(d.slug)).effective_on) order by d.sort, d.slug), '[]'::jsonb)
  from public.policy_documents d where not d.archived and (public.policy_current(d.slug)).id is not null
$$;
revoke all on function public.public_policy(text), public.public_policies() from public;
grant execute on function public.public_policy(text), public.public_policies() to anon, authenticated, service_role;

-- For administrators: every document with where it stands.
create function public.admin_policies() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('slug', d.slug, 'category', d.category, 'title', d.title, 'titleEn', d.title_en, 'consent', d.consent, 'audience', d.audience,
      'purpose', d.purpose, 'archived', d.archived,
      'version', (public.policy_current(d.slug)).version, 'effectiveOn', (public.policy_current(d.slug)).effective_on,
      'next', (select jsonb_build_object('version', n.version, 'effectiveOn', n.effective_on) from public.policy_versions n
               where n.slug = d.slug and n.status = 'published' and n.effective_on > (now() at time zone 'Asia/Seoul')::date order by n.version desc limit 1),
      'draft', (select jsonb_build_object('version', v.version, 'updatedAt', v.updated_at) from public.policy_versions v where v.slug = d.slug and v.status = 'draft'),
      'versions', (select count(*) from public.policy_versions v where v.slug = d.slug and v.status = 'published')) order by d.sort, d.slug), '[]'::jsonb)
    from public.policy_documents d);
end $$;
-- For administrators: one document with all its versions, newest first.
create function public.admin_policy(p_slug text) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  return (select jsonb_build_object('slug', d.slug, 'category', d.category, 'title', d.title, 'titleEn', d.title_en, 'consent', d.consent, 'audience', d.audience,
      'purpose', d.purpose, 'archived', d.archived, 'current', (public.policy_current(d.slug)).version,
      'versions', (select coalesce(jsonb_agg(jsonb_build_object('version', v.version, 'status', v.status, 'effectiveOn', v.effective_on, 'note', v.change_note, 'sections', v.sections,
          'publishedAt', v.published_at, 'updatedAt', v.updated_at, 'by', (select p.name from public.profiles p where p.id = coalesce(v.published_by, v.updated_by))) order by v.version desc), '[]'::jsonb)
        from public.policy_versions v where v.slug = d.slug))
    from public.policy_documents d where d.slug = p_slug);
end $$;

-- Saves what a document is (a new one is made when the slug is not there yet) and its draft: the draft that is
-- being written, or a new one numbered after the last version. Nothing a member sees changes until it is published.
create function public.admin_policy_save(p_slug text, p_doc jsonb, p_sections jsonb, p_note text default '') returns integer language plpgsql security definer set search_path='' as $$
declare v_slug text := lower(btrim(coalesce(p_slug, ''))); v_title text := btrim(coalesce(p_doc->>'title', '')); item jsonb; made integer; is_new boolean;
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  if v_slug !~ '^[a-z][a-z0-9-]{1,39}$' then raise exception 'Invalid slug' using errcode='22023'; end if;
  if length(v_title) not between 1 and 120 then raise exception 'Invalid title' using errcode='22023'; end if;
  if p_sections is null or jsonb_typeof(p_sections) <> 'array' or jsonb_array_length(p_sections) not between 1 and 60 then raise exception 'Invalid sections' using errcode='22023'; end if;
  for item in select * from jsonb_array_elements(p_sections) loop
    if jsonb_typeof(item) <> 'object' or length(btrim(coalesce(item->>'h', ''))) not between 1 and 200 or length(btrim(coalesce(item->>'b', ''))) not between 1 and 20000
       or length(coalesce(item->>'h_en', '')) > 300 or length(coalesce(item->>'b_en', '')) > 30000 then raise exception 'Invalid sections' using errcode='22023'; end if;
  end loop;
  is_new := not exists (select 1 from public.policy_documents where slug = v_slug);
  insert into public.policy_documents(slug, category, title, title_en, consent, audience, purpose)
    values (v_slug, coalesce(p_doc->>'category', 'service'), v_title, left(coalesce(p_doc->>'titleEn', ''), 160), coalesce(p_doc->>'consent', 'notice'), coalesce(p_doc->>'audience', 'all'), left(coalesce(p_doc->>'purpose', ''), 600))
    on conflict (slug) do update set category = excluded.category, title = excluded.title, title_en = excluded.title_en, consent = excluded.consent, audience = excluded.audience, purpose = excluded.purpose;
  update public.policy_versions set sections = p_sections, change_note = left(coalesce(p_note, ''), 600), updated_at = now(), updated_by = auth.uid()
    where slug = v_slug and status = 'draft' returning version into made;
  if made is null then
    insert into public.policy_versions(slug, version, sections, change_note, updated_by)
      values (v_slug, (select coalesce(max(version), 0) + 1 from public.policy_versions where slug = v_slug), p_sections, left(coalesce(p_note, ''), 600), auth.uid()) returning version into made;
  end if;
  if is_new then
    insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
      values(auth.uid(),'policy_create',auth.uid(),'Policy document made',null,jsonb_build_object('slug',v_slug,'title',v_title));
  end if;
  return made;
exception when check_violation then raise exception 'Invalid document' using errcode='22023';
end $$;

-- Publishes the draft: from p_effective (today or later, Korean calendar) it is what members are shown.
create function public.admin_policy_publish(p_slug text, p_effective date) returns integer language plpgsql security definer set search_path='' as $$
declare made integer; today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  if p_effective is null or p_effective < today or p_effective > today + 365 then raise exception 'Invalid day' using errcode='22023'; end if;
  if exists (select 1 from public.policy_versions where slug = p_slug and status = 'published' and effective_on > p_effective) then raise exception 'A later version is already announced' using errcode='22023'; end if;
  update public.policy_versions set status = 'published', effective_on = p_effective, published_at = now(), published_by = auth.uid()
    where slug = p_slug and status = 'draft' returning version into made;
  if made is null then raise exception 'No draft' using errcode='P0002'; end if;
  insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
    values(auth.uid(),'policy_publish',auth.uid(),'Policy version published',null,jsonb_build_object('slug',p_slug,'version',made,'effective_on',p_effective));
  return made;
end $$;
-- Throws the draft away; published versions are never removed.
create function public.admin_policy_draft_drop(p_slug text) returns boolean language plpgsql security definer set search_path='' as $$
declare gone integer;
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  delete from public.policy_versions where slug = p_slug and status = 'draft';
  get diagnostics gone = row_count;
  -- A document that never had a published version goes with its only draft.
  delete from public.policy_documents d where d.slug = p_slug and not exists (select 1 from public.policy_versions v where v.slug = d.slug);
  return gone > 0;
end $$;
-- Takes a document off the site (or puts it back) without losing its versions.
create function public.admin_policy_archive(p_slug text, p_archived boolean) returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  update public.policy_documents set archived = coalesce(p_archived, false) where slug = p_slug;
  if not found then raise exception 'No document' using errcode='P0002'; end if;
  insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
    values(auth.uid(),'policy_archive',auth.uid(),'Policy document taken off or put back',null,jsonb_build_object('slug',p_slug,'archived',coalesce(p_archived, false)));
  return coalesce(p_archived, false);
end $$;
revoke all on function public.admin_policies(), public.admin_policy(text), public.admin_policy_save(text, jsonb, jsonb, text), public.admin_policy_publish(text, date),
  public.admin_policy_draft_drop(text), public.admin_policy_archive(text, boolean) from public, anon;
grant execute on function public.admin_policies(), public.admin_policy(text), public.admin_policy_save(text, jsonb, jsonb, text), public.admin_policy_publish(text, date),
  public.admin_policy_draft_drop(text), public.admin_policy_archive(text, boolean) to authenticated, service_role;
notify pgrst, 'reload schema';
commit;
