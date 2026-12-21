import { getUiLocale } from './i18n/locale';
export const ADMIN_SECTIONS = [
  { id: 'dashboard', label: '운영 현황', icon: 'dashboard', group: '개요' },
  { id: 'presence', label: '접속 현황', icon: 'monitoring', group: '개요' },
  { id: 'calls', label: '화상 연결 현황', icon: 'videocam', group: '개요' },
  { id: 'members', label: '회원 관리', icon: 'manage_accounts', group: '회원' },
  { id: 'students', label: '학생 관리', icon: 'groups', group: '회원' },
  { id: 'teachers', label: '쌤 관리', icon: 'school', group: '회원' },
  { id: 'teacher_pending', label: '승인 대기 쌤', icon: 'task_alt', group: '회원' },
  { id: 'lessons', label: '수업 상품', icon: 'menu_book', group: '수업·예약' },
  { id: 'lesson_config', label: '수업 등록 관리', icon: 'tune', group: '수업·예약' },
  { id: 'sessions', label: '수업 일정', icon: 'event', group: '수업·예약' },
  { id: 'bookings', label: '예약 내역', icon: 'event_available', group: '수업·예약' },
  { id: 'payments', label: '결제 내역', icon: 'payments', group: '결제·정산' },
  { id: 'settlements', label: '정산 내역', icon: 'account_balance', group: '결제·정산' },
  { id: 'withdrawals', label: '출금 요청', icon: 'account_balance_wallet', group: '결제·정산' },
  { id: 'operations', label: '요청·환불·지급 처리', icon: 'task_alt', group: '결제·정산' },
  { id: 'settings', label: '사이트 설정', icon: 'tune', group: '운영' },
  { id: 'reviews', label: '리뷰 모니터링', icon: 'rate_review', group: '운영' },
  { id: 'coupons', label: '쿠폰 관리', icon: 'confirmation_number', group: '운영' },
  { id: 'policies', label: '약관 관리', icon: 'gavel', group: '운영' },
  { id: 'tickets', label: '신고·문의', icon: 'rate_review', group: '운영' },
  { id: 'messages', label: '메시지 모니터링', icon: 'admin_panel_settings', group: '운영' },
  { id: 'audit', label: '관리 변경 이력', icon: 'history', group: '운영' },
  { id: 'errors', label: '에러 로그', icon: 'bug_report', group: '운영' },
  { id: 'menus', label: '메뉴 관리', icon: 'menu', group: '운영' },
  { id: 'home', label: '추천 쌤 관리', icon: 'campaign', group: '운영' },
] as const;

export const ADMIN_NAVIGATION = ADMIN_SECTIONS.filter((item) => item.id !== 'members' && item.id !== 'sessions' && item.id !== 'bookings').map(item => item.id === 'lessons' ? { ...item, label: '수업·예약 관리' } : item);

export type AdminSection = typeof ADMIN_SECTIONS[number]['id'];

/** The areas of the console. A grade opens some of them; the database refuses the rest (see migration 0159). */
export type AdminArea = 'overview' | 'members' | 'lessons' | 'finance' | 'support' | 'settings' | 'safety' | 'admins';
export type AdminGrade = 'owner' | 'manager' | 'support' | 'finance';
export type AdminAccess = { grade: AdminGrade; areas: AdminArea[]; /** Flagged messages waiting to be read; only for a grade that may read them. */ openFlags: number | null };
export const ADMIN_GRADES: Record<AdminGrade, { label: [string, string]; does: [string, string] }> = {
  owner: { label: ['Owner', '최고 관리자'], does: ['Everything, and the only grade that gives grades and reads flagged messages.', '모든 메뉴. 관리자 등급을 주고 위험 메시지를 확인하는 유일한 등급입니다.'] },
  manager: { label: ['Manager', '운영 관리자'], does: ['Members, lessons, payments and settlements, support, site settings.', '회원·수업·결제·정산·신고·문의·사이트 설정.'] },
  support: { label: ['Members and lessons', '회원·수업 담당'], does: ['Members, lessons, reports, questions and reviews. No money, no settings.', '회원·수업·신고·문의·리뷰. 결제·정산과 설정은 볼 수 없습니다.'] },
  finance: { label: ['Settlements', '정산 담당'], does: ['Payments, settlements, withdrawals and refunds only.', '결제·정산·출금·환불만.'] },
};
export const ADMIN_SECTION_AREA: Record<AdminSection, AdminArea> = {
  dashboard: 'overview', presence: 'overview', calls: 'overview', errors: 'overview',
  members: 'members', students: 'members', teachers: 'members', teacher_pending: 'members',
  lessons: 'lessons', sessions: 'lessons', bookings: 'lessons', lesson_config: 'settings',
  payments: 'finance', settlements: 'finance', withdrawals: 'finance', operations: 'finance',
  reviews: 'support', tickets: 'support',
  settings: 'settings', coupons: 'settings', policies: 'settings', audit: 'settings', menus: 'settings', home: 'settings',
  messages: 'safety',
};
export type AdminRow = { id: string; [key: string]: unknown };
export type AdminList = { rows: AdminRow[]; total: number; page: number; pageSize: number };
export type AdminMember = {
  application: Record<string, unknown> | null; profile: AdminRow;
  /** What the teacher answered in the application, and the evidence sent for badges. */
  form?: { timeZone: string | null; languages: { language: string; level: string }[]; teachingLevels: string[] } | null;
  credentials?: { id: string; kind: 'korean_teacher_license' | 'degree' | 'training_course'; detail: string; status: 'pending' | 'approved' | 'rejected'; feedback: string; filePath: string; createdAt: string }[]; teacher: Record<string, unknown> | null; email: string;
  lastSignInAt: string | null; note: string; noteUpdatedAt: string | null;
  /** What the member told us about themselves, from every place it is kept. */
  about?: {
    joinedAt?: string | null; providers?: string[]; timeZone?: string | null; flagCountry?: string | null; lastSeenAt?: string | null; daysSeen?: number;
    welcome?: { gender: string | null; ageGroup: string | null; reasons: string[] | null; methods: string[] | null } | null;
    card?: { nickname: string | null; intro: string | null; favoriteWord: string | null; interests: string[] | null; isPublic: boolean } | null;
    matching?: { languages: { language: string; level: string }[] | null; communicationLanguage: string | null; interests: string[] | null; goals: string[] | null; styles: string[] | null; traits: string[] | null; mbti: string | null; enabled: boolean } | null;
  };
  bookings: number; lessons: number; sessions: number; reviews: number;
};
export type AdminDashboard = {
  systemJobs?: { jobname: string; active: boolean; status: string | null; start_time: string | null }[];
  openTickets: number; processingTickets: number; members: number; students: number; teachers: number; newMembers: number;
  unverifiedTeachers: number; lessons: number; unpublishedLessons: number;
  upcomingSessions: number; pendingBookings: number; pendingPayments: number;
  pendingWithdrawals: number; pendingSettlements: number; lowReviews: number; missingPortraits: number;
  revenue: { currency: string; succeeded: number; refunded: number }[]; generatedAt: string;
};
export type AdminAction = {
  kind: 'profile' | 'note' | 'teacher_review' | 'support_ticket' | 'lesson_published' | 'coupon_active' | 'teacher_featured' | 'home_banner';
  id: string; title: string; description: string; data: Record<string, unknown>; expected: Record<string, unknown>;
};
export type HomeBanner = {
  tag: string; title: string; cta_label: string; cta_href: string; image_scene: 'cafe' | 'desk' | 'seoul'; is_active: boolean; updated_at: string;
};
export type HomeFeaturedTeacher = { profile_id: string; featured_rank: number; is_verified: boolean; name: string };
export type HomeData = { banner: HomeBanner; featured: HomeFeaturedTeacher[] };

export const STATUS_LABELS: Record<string, string> = {
  not_applied: '신청 전', review_pending: '심사 대기', needs_changes: '보완 요청', approved: '승인', review_rejected: '반려',
  ticket_open: '접수', ticket_processing: '처리 중', ticket_resolved: '처리 완료',
  inquiry: '문의', report: '신고', booking: '예약·취소', payment: '결제·환불', account: '계정·로그인', lesson: '수업 이용', other: '기타',
  teacher_review: '쌤 심사', teacher_resubmit: '쌤 재심사 요청', support_ticket: '신고·문의 처리',
  verified: '인증 완료', unverified: '미인증', published: '공개', unpublished: '비공개',
  scheduled: '예정', ongoing: '진행 중', completed: '완료', cancelled: '취소',
  pending_payment: '결제 대기', confirmed: '예약 확정', no_show: '미참석',
  pending: '대기', succeeded: '결제 완료', refunded: '환불', requested: '출금 요청', processing: '처리 중', rejected: '거절', paid: '정산 적립',
  low: '별점 2점 이하', unanswered: '답변 대기 (3점 이상)', replied: '답변 완료 (3점 이상)',
  active: '사용 가능', inactive: '사용 중지', expired: '기간 만료',
  lesson_request: '수업 수정 요청', lesson_edit: '수업 정보 수정', lesson_submitted: '수업 수정 제출', lesson_reviewed: '수업 수정 확인',
  profile: '회원 정보 수정', note: '관리 메모 수정', teacher_verified: '쌤 인증 변경', lesson_published: '수업 공개 변경', coupon_active: '쿠폰 상태 변경',
  teacher_featured: '메인 노출 설정', admin_role: '관리자 권한 변경', admin_grade: '관리자 등급 변경', message_view: '위험 메시지 대화 열람', message_flag: '위험 메시지 판정', watch_term: '감시 단어 변경', usd_rate: '가격 표시 환율 변경', call_relay: '화상 연결 방식 변경', lesson_capacity_all: '수업 인원 일괄 적용', coupon_create: '쿠폰 생성', policy_create: '약관 문서 추가', policy_publish: '약관 버전 게시', policy_archive: '약관 문서 내림·올림', one_on_one_open: '1:1 수업 허용 변경', site_place: '맵 공간 열기·닫기 변경', account_restriction: '이용 제한 변경', home_banner: '메인 배너 수정',
  student: '학생', teacher: '쌤', admin: '관리자', group: '그룹 수업', '1on1': '1:1 수업', free_trial: '무료 체험',
  beginner: '입문', elementary: '초급', intermediate: '중급', advanced: '고급', topik1: 'TOPIK I', topik2: 'TOPIK II',
  card: '카드', paypal: 'PayPal', kakaopay: '카카오페이', fixed: '정액 할인', percent: '정률 할인',
  seoul: '서울 골목', cafe: '카페', desk: '학습 책상',
};
export const ADMIN_FILTERS: Partial<Record<AdminSection, string[]>> = {
  teachers: ['review_pending', 'needs_changes', 'approved', 'review_rejected'], lessons: ['published', 'unpublished'],
  sessions: ['scheduled', 'ongoing', 'completed', 'cancelled'],
  bookings: ['pending_payment', 'confirmed', 'completed', 'cancelled', 'no_show'],
  payments: ['pending', 'succeeded', 'refunded', 'cancelled'], settlements: ['pending', 'paid'],
  withdrawals: ['requested', 'processing', 'completed', 'rejected'], reviews: ['low', 'unanswered', 'replied'],
  tickets: ['ticket_open', 'ticket_processing', 'ticket_resolved'],
  coupons: ['active', 'inactive', 'expired'], audit: ['lesson_request','lesson_edit','lesson_submitted','lesson_reviewed','teacher_review', 'teacher_resubmit', 'support_ticket', 'admin_grade', 'message_view', 'message_flag', 'watch_term', 'profile', 'note', 'teacher_verified', 'lesson_published', 'coupon_active', 'teacher_featured', 'home_banner', 'admin_role', 'usd_rate', 'call_relay', 'lesson_capacity_all', 'coupon_create', 'one_on_one_open', 'site_place', 'policy_create', 'policy_publish', 'policy_archive'],
};
export const ADMIN_COLUMNS: Record<Exclude<AdminSection, 'messages' | 'dashboard' | 'home' | 'menus' | 'lesson_config' | 'presence' | 'errors' | 'operations' | 'settings' | 'calls' | 'policies'>, [string, string][]> = {
  teacher_pending: [['name', '쌤'], ['email', '이메일'], ['headline', '한 줄 소개'], ['specialties', '전문 분야'], ['review_status', '심사 상태'], ['review_updated_at', '신청·갱신일']],
  members: [['name', '회원'], ['role', '계정 유형'], ['native_language', '모국어'], ['bookings', '예약 수'], ['lessons', '수업 수'], ['created_at', '가입일']],
  students: [['name', '학생'], ['korean_level', '한국어 수준'], ['native_language', '모국어'], ['bookings', '예약 수'], ['has_note', '관리 메모'], ['created_at', '가입일']],
  teachers: [['name', '쌤'], ['review_status', '심사 상태'], ['featured_rank', '메인 노출'], ['specialties', '전문 분야'], ['rating_avg', '평점'], ['lessons', '수업 수'], ['created_at', '가입일']],
  lessons: [['title', '수업명'], ['teacher_name', '쌤'], ['type', '유형'], ['price', '가격'], ['capacity', '정원'], ['is_published', '공개 상태'], ['created_at', '등록일']],
  sessions: [['title', '수업명'], ['teacher_name', '쌤'], ['scheduled_at', '수업 시간'], ['enrolled_count', '참여 인원'], ['capacity', '정원'], ['status', '상태']],
  bookings: [['student_name', '학생'], ['teacher_name', '쌤'], ['title', '수업명'], ['scheduled_at', '수업 시간'], ['status', '예약 상태'], ['created_at', '예약일']],
  payments: [['student_name', '학생'], ['title', '수업명'], ['amount', '결제 금액'], ['payment_environment', '결제 환경'], ['method', '결제 수단'], ['verified_payment', '결제 검증'], ['status', '상태'], ['created_at', '결제일']],
  settlements: [['teacher_name', '쌤'], ['period_start', '기간 시작'], ['period_end', '기간 종료'], ['gross_amount', '총액'], ['platform_fee', '수수료'], ['net_amount', '정산액'], ['verified_settlement', '정산 검증'], ['status', '상태']],
  withdrawals: [['teacher_name', '쌤'], ['amount', '신청 금액'], ['bank_name', '은행'], ['account_number', '계좌 끝 4자리'], ['status', '상태'], ['created_at', '신청일']],
  reviews: [['student_name', '학생'], ['teacher_name', '쌤'], ['rating', '별점'], ['text', '리뷰'], ['teacher_reply', '쌤 답변'], ['created_at', '작성일']],
  coupons: [['code', '쿠폰 코드'], ['title', '쿠폰명'], ['discount_type', '할인 유형'], ['discount_value', '할인 값'], ['issued', '등록 수'], ['is_active', '사용 허용'], ['expires_at', '만료일']],
  tickets: [['title', '제목'], ['requester_name', '접수자'], ['requester_role', '가입 역할'], ['kind', '유형'], ['category', '분야'], ['status', '상태'], ['created_at', '접수일']],
  audit: [['actor_name', '작업자'], ['action', '작업'], ['reason', '변경 사유'], ['target_id', '대상 ID'], ['created_at', '변경일']],
};

export const DETAIL_LABELS: Record<string, string> = {
  ...Object.fromEntries(Object.values(ADMIN_COLUMNS).flat()),
  body: '접수 내용', response: '회원에게 공개되는 답변', internal_note: '관리자 내부 메모', feedback: '쌤에게 공개되는 심사 안내', reviewed_at: '심사일', requester_id: '접수자 ID', review_updated_at: '심사 갱신일',
  id: '고유 ID', updated_at: '수정일', avatar_url: '프로필 사진 URL', avatar_is_generated: 'AI 생성 사진',
  role: '계정 유형', profile_id: '회원 ID', teacher_id: '쌤 ID', student_id: '학생 ID',
  headline: '한 줄 소개', bio: '자기소개', country: '국가', years_experience: '경력(년)', rating_count: '리뷰 수',
  online_experience: '온라인 수업 경험', intro_video_url: '소개 영상', submitted_at: '신청일', terms_agreed_at: '약관 동의일', media_consent_at: '공개 동의일',
  description: '수업 소개', level: '난이도', scheduling_mode: '일정 방식',
  duration_minutes: '수업 시간(분)', package_type: '예약 유형', currency: '통화',
  pg_transaction_id: '결제 거래 ID', paid_at: '지급일', processed_at: '처리일', account_holder: '예금주',
  actor_id: '관리자 ID', note: '관리 메모', updated_by: '메모 수정자', min_order_amount: '최소 주문액',
  featured_rank: '메인 노출 순서', tag: '배너 태그', cta_label: '배너 버튼 문구', cta_href: '배너 버튼 링크', image_scene: '배너 배경 이미지',
};

// Keep member names, descriptions and correspondence exactly as submitted.
export const adminAuthoredFields = new Set([
  'account_holder', 'actor_name', 'admin_note', 'bio', 'body', 'code', 'description',
  'email', 'feedback', 'headline', 'internal_note', 'name', 'note', 'reason',
  'requester_name', 'response', 'student_name', 'teacher_name', 'teacher_reply', 'text', 'title',
]);

export function adminDisplay(key: string, value: unknown, row: Record<string, unknown> = {}): string {
  if (key === 'payment_environment') return value === 'test' ? '테스트 · 실제 청구 없음' : value === 'live' ? '실결제' : '—';
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') {
    if (key === 'verified_payment' || key === 'verified_settlement') return value ? '검증 완료' : '미검증 기록';
    if (key === 'is_verified') return value ? '인증 완료' : '미인증';
    if (key === 'is_published') return value ? '공개' : '비공개';
    if (key === 'has_note') return value ? '메모 있음' : '없음';
    return value ? '예' : '아니요';
  }
  if (Array.isArray(value)) return value.map(String).join(', ') || '—';
  if (typeof value === 'object') return '상세 내역';
  if (/_at$/.test(key)) {
    const date = new Date(String(value));
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString(getUiLocale(), { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  }
  if (['amount', 'price', 'gross_amount', 'platform_fee', 'net_amount', 'min_order_amount'].includes(key)) {
    return `${Number(value).toLocaleString(getUiLocale())} ${String(row.currency || 'KRW')}`;
  }
  if (key === 'discount_value') return `${Number(value).toLocaleString()}${row.discount_type === 'percent' ? '%' : '원'}`;
  if (['status', 'review_status', 'requester_role', 'kind', 'category', 'action', 'role', 'active_role', 'type', 'korean_level', 'method', 'discount_type', 'image_scene'].includes(key)) return STATUS_LABELS[String(value)] || String(value);
  return String(value);
}
