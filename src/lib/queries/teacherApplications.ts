import { explain } from './errors';
import { createClient } from '@/lib/supabase/client';

export type TeacherApplicationStatus = 'not_applied' | 'review_pending' | 'needs_changes' | 'approved' | 'review_rejected';

export type TeacherApplicationData = {
  status: TeacherApplicationStatus;
  feedback: string;
  reviewed_at: string | null;
  updated_at: string;
};

export async function getMyTeacherApplication(): Promise<TeacherApplicationData | null> {
  const { data, error } = await createClient().rpc('my_teacher_application');
  if (error) throw new Error('심사 상태를 확인하지 못했습니다. 다시 시도해주세요.');
  if (data) return data as TeacherApplicationData;
  const { data: prepared, error: prepareError } = await createClient().rpc('ensure_my_teacher_application');
  if (prepareError || !prepared) throw new Error('신청 준비 정보를 만들지 못했습니다. 잠시 후 다시 시도해주세요.');
  return prepared as TeacherApplicationData;
}

export async function submitTeacherApplication(expectedUpdatedAt: string): Promise<TeacherApplicationData> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc('submit_teacher_application', {
    p_expected: expectedUpdatedAt,
  });
  if (error) {
    // The database's own refusals for this form are written in Korean; anything else is not shown as it is.
    throw new Error(/[가-힣]/.test(error.message ?? '') ? error.message : explain(error, [], '신청을 보내지 못했어요. 새로고침한 뒤 다시 시도해 주세요.'));
  }
  return data as TeacherApplicationData;
}

/** The three badges a teacher can earn by showing evidence. English and Korean names, and what to write beside the file. */
export const CREDENTIALS = {
  korean_teacher_license: { en: 'Korean teacher licence', ko: '한국어교원 자격', short: { en: 'Licensed', ko: '교원자격' }, hint: { en: 'Grade 1, 2 or 3', ko: '1급 · 2급 · 3급' } },
  degree: { en: 'Related degree', ko: '전공·학위', short: { en: 'Degree', ko: '전공·학위' }, hint: { en: 'e.g. MA in Korean language education', ko: '예: 한국어교육학 석사' } },
  training_course: { en: 'Teacher training course', ko: '양성과정 수료', short: { en: 'Trained', ko: '양성과정' }, hint: { en: 'e.g. the institution', ko: '예: 수료 기관' } },
} as const;
export type CredentialKind = keyof typeof CREDENTIALS;
export const credentialKinds = Object.keys(CREDENTIALS) as CredentialKind[];
export type TeacherCredential = { id: string; kind: CredentialKind; detail: string; status: 'pending' | 'approved' | 'rejected'; feedback: string; filePath: string };
/** An approved badge as the public sees it. */
export type TeacherBadge = { kind: CredentialKind; detail: string };

export type TeacherApplicationForm = TeacherApplicationData & {
  name: string; avatarUrl: string | null; avatarIsGenerated: boolean; country: string; timeZone: string;
  languages: { language: string; level: string }[]; teachingLevels: string[];
  specialties: string[]; yearsExperience: number | null; onlineExperience: boolean | null;
  headline: string; bio: string; introVideoUrl: string;
  termsAgreed: boolean; mediaConsent: boolean; credentials: TeacherCredential[];
};
/** The answers a step may save. */
export type TeacherApplicationAnswers = Partial<Pick<TeacherApplicationForm, 'name' | 'country' | 'timeZone' | 'languages' | 'teachingLevels' |
  'specialties' | 'headline' | 'bio' | 'introVideoUrl' | 'termsAgreed' | 'mediaConsent'>> & { yearsExperience?: number; onlineExperience?: boolean };

const fail = (error: { message?: string; code?: string }, fallback: string) =>
  new Error(error.code === '22023' && error.message ? error.message : fallback);

export async function getTeacherApplicationForm(): Promise<TeacherApplicationForm> {
  // The application record is made on the first visit.
  await getMyTeacherApplication();
  const { data, error } = await createClient().rpc('my_teacher_application_form');
  if (error || !data) throw new Error('신청서를 불러오지 못했습니다. 다시 시도해주세요.');
  return data as unknown as TeacherApplicationForm;
}
export async function saveTeacherApplicationForm(answers: TeacherApplicationAnswers): Promise<TeacherApplicationForm> {
  const { data, error } = await createClient().rpc('save_teacher_application_form', { p_data: answers });
  if (error || !data) throw fail(error ?? {}, '저장하지 못했습니다. 연결을 확인하고 다시 시도해주세요.');
  return data as unknown as TeacherApplicationForm;
}

const EVIDENCE_TYPES: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const EVIDENCE_ACCEPT = Object.keys(EVIDENCE_TYPES).join(',');
/** Stores the evidence in the teacher's private folder and asks for the badge. The file it replaces is removed. */
export async function submitTeacherCredential(teacher: string, kind: CredentialKind, detail: string, file: File, replaced?: string): Promise<TeacherApplicationForm> {
  const extension = EVIDENCE_TYPES[file.type];
  if (!extension || !file.size || file.size > 10 * 1024 * 1024) throw new Error('10MB 이하의 PDF·JPG·PNG·WebP 파일을 선택해주세요.');
  const db = createClient(), files = db.storage.from('teacher-credentials');
  const path = teacher + '/' + crypto.randomUUID() + '.' + extension;
  const { error: uploadError } = await files.upload(path, file, { contentType: file.type });
  if (uploadError) throw new Error('파일을 올리지 못했습니다. 다시 시도해주세요.');
  const { data, error } = await db.rpc('submit_teacher_credential', { p_kind: kind, p_detail: detail, p_path: path });
  if (error || !data) {
    await files.remove([path]);
    throw fail(error ?? {}, '인증 신청을 저장하지 못했습니다. 다시 시도해주세요.');
  }
  if (replaced && replaced !== path) await files.remove([replaced]);
  return data as unknown as TeacherApplicationForm;
}
export async function removeTeacherCredential(credential: TeacherCredential): Promise<TeacherApplicationForm> {
  const db = createClient();
  const { data, error } = await db.rpc('remove_teacher_credential', { p_kind: credential.kind });
  if (error || !data) throw new Error('삭제하지 못했습니다. 다시 시도해주세요.');
  await db.storage.from('teacher-credentials').remove([credential.filePath]);
  return data as unknown as TeacherApplicationForm;
}
/** A short-lived link to an evidence file, for its owner or an administrator. */
export async function credentialFileUrl(path: string): Promise<string> {
  const { data, error } = await createClient().storage.from('teacher-credentials').createSignedUrl(path, 300);
  if (error || !data) throw new Error('파일을 열지 못했습니다. 다시 시도해주세요.');
  return data.signedUrl;
}
export async function reviewTeacherCredential(id: string, status: 'approved' | 'rejected', feedback: string): Promise<void> {
  const { error } = await createClient().rpc('admin_review_teacher_credential', { p_id: id, p_status: status, p_feedback: feedback });
  if (error) throw new Error(error.code === '42501' ? '관리자 권한을 확인할 수 없습니다.' : '처리하지 못했습니다. 다시 시도해주세요.');
}

/** The identity documents a teacher may send. Only the teacher and the administrators ever see the file. */
export const IDENTITY_DOCUMENTS = {
  passport: { en: 'Passport', ko: '여권' },
  national_id: { en: 'National ID card', ko: '주민등록증·국가 신분증' },
  driver_license: { en: 'Driving licence', ko: '운전면허증' },
  residence_card: { en: 'Residence card', ko: '외국인등록증·거주증' },
} as const;
export type IdentityDocumentType = keyof typeof IDENTITY_DOCUMENTS;
export type TeacherIdentity = { docType: IdentityDocumentType; filePath: string; status: 'pending' | 'approved' | 'rejected'; feedback: string; at: string };
export async function getMyTeacherIdentity(): Promise<TeacherIdentity | null> {
  const { data, error } = await createClient().rpc('my_teacher_identity');
  if (error) throw new Error('신분증 제출 상태를 불러오지 못했습니다. 다시 시도해주세요.');
  return (data ?? null) as TeacherIdentity | null;
}
/** Stores the document in the teacher's private folder and asks for it to be checked. The file it replaces is removed. */
export async function submitTeacherIdentity(teacher: string, type: IdentityDocumentType, file: File, replaced?: string): Promise<TeacherIdentity> {
  const extension = EVIDENCE_TYPES[file.type];
  if (!extension || !file.size || file.size > 10 * 1024 * 1024) throw new Error('10MB 이하의 PDF·JPG·PNG·WebP 파일을 선택해주세요.');
  const db = createClient(), files = db.storage.from('teacher-credentials');
  const path = teacher + '/identity-' + crypto.randomUUID() + '.' + extension;
  const { error: uploadError } = await files.upload(path, file, { contentType: file.type });
  if (uploadError) throw new Error('파일을 올리지 못했습니다. 다시 시도해주세요.');
  const { data, error } = await db.rpc('submit_teacher_identity', { p_type: type, p_path: path });
  if (error || !data) { await files.remove([path]); throw fail(error ?? {}, '신분증을 저장하지 못했습니다. 다시 시도해주세요.'); }
  if (replaced && replaced !== path) await files.remove([replaced]);
  return data as unknown as TeacherIdentity;
}
export async function removeTeacherIdentity(identity: TeacherIdentity): Promise<void> {
  const db = createClient();
  const { data, error } = await db.rpc('remove_teacher_identity');
  if (error || data !== true) throw new Error('삭제하지 못했습니다. 다시 시도해주세요.');
  await db.storage.from('teacher-credentials').remove([identity.filePath]);
}
/** What an administrator checks about one teacher: the identity document, and the subjects they may open lessons in (null: all). */
export type AdminTeacherChecks = { identity: TeacherIdentity | null; categories: string[] | null };
export async function getAdminTeacherChecks(teacher: string): Promise<AdminTeacherChecks> {
  const { data, error } = await createClient().rpc('admin_teacher_checks', { p_teacher: teacher });
  if (error || !data) throw new Error(error?.code === '42501' ? '관리자 권한을 확인할 수 없습니다.' : '확인 항목을 불러오지 못했습니다.');
  return data as unknown as AdminTeacherChecks;
}
export async function reviewTeacherIdentity(teacher: string, status: 'approved' | 'rejected', feedback: string): Promise<void> {
  const { error } = await createClient().rpc('admin_review_teacher_identity', { p_teacher: teacher, p_status: status, p_feedback: feedback });
  if (error) throw new Error(error.code === '42501' ? '관리자 권한을 확인할 수 없습니다.' : '처리하지 못했습니다. 다시 시도해주세요.');
}
export async function setTeacherCategories(teacher: string, categories: string[]): Promise<void> {
  const { error } = await createClient().rpc('admin_set_teacher_categories', { p_teacher: teacher, p_categories: categories });
  if (error) throw new Error(error.code === '42501' ? '관리자 권한을 확인할 수 없습니다.' : '저장하지 못했습니다. 다시 시도해주세요.');
}
/** The subjects the teacher may open lessons in; null when every subject is open to them. */
export async function getMyLessonCategories(): Promise<string[] | null> {
  const { data, error } = await createClient().rpc('my_lesson_categories');
  if (error) return null;
  return Array.isArray(data) ? data as string[] : null;
}
