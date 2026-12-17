'use client';

import type { ReactNode } from 'react';
import { TeacherImage } from '@/components/shared/LearningImage';
import { adminDisplay, type AdminMember } from '@/lib/admin';
import { countryName, isCountryCode } from '@/lib/profile-flag';
import { languages, proficiency } from '@/lib/queries/matching';
import { LessonCapacitySetting } from './LessonCapacitySetting';

const YEARS: Record<number, string> = { 0: '1년 미만', 1: '1년', 2: '2년', 3: '3~4년', 5: '5~6년', 7: '7~9년', 10: '10년 이상' };
const STATUS_TONE: Record<string, string> = {
  review_pending: 'bg-amber-100 text-amber-900', needs_changes: 'bg-sky-100 text-sky-900', approved: 'bg-emerald-100 text-emerald-900',
  review_rejected: 'bg-red-100 text-red-900', not_applied: 'bg-slate-200 text-slate-700',
};
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';

/** One titled block of the application. */
function Block({ title, children }: { title: string; children: ReactNode }) {
  return <section className="rounded-xl border border-slate-200 bg-white p-4"><h4 className="mb-3 text-sm font-bold text-slate-900">{title}</h4><dl className="space-y-3">{children}</dl></section>;
}
/** A question and the teacher's answer. An answer that is missing is said so, in amber, so a gap is seen at a glance. */
function Answer({ label, children, empty }: { label: string; children?: ReactNode; empty?: boolean }) {
  return <div><dt className="text-xs font-medium text-slate-500">{label}</dt>
    <dd className="mt-1 break-words text-sm leading-relaxed text-slate-900 [overflow-wrap:anywhere]">{empty ? <span className="rounded bg-amber-50 px-1.5 py-0.5 text-xs font-semibold text-amber-800">미입력</span> : children}</dd></div>;
}
function Chips({ items }: { items: string[] }) {
  return <ul className="flex flex-wrap gap-1.5">{items.map(item => <li key={item} translate="no" className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{item}</li>)}</ul>;
}

/**
 * A teacher as the administrator reviews them: who they are at the top, then the application laid out the way the teacher
 * filled it in (introduction, teaching, languages, agreements). Everything is read here without opening another screen.
 */
export function AdminTeacherProfile({ member }: { member: AdminMember }) {
  const profile = member.profile as Record<string, unknown>, teacher = (member.teacher ?? {}) as Record<string, unknown>;
  const application = (member.application ?? {}) as Record<string, unknown>;
  const name = text(profile.name), status = text(application.status);
  const country = text(teacher.country), specialties = Array.isArray(teacher.specialties) ? teacher.specialties.map(String) : [];
  const years = typeof teacher.years_experience === 'number' ? teacher.years_experience : null;
  const online = typeof teacher.online_experience === 'boolean' ? teacher.online_experience : null;
  const video = text(teacher.intro_video_url), headline = text(teacher.headline), bio = text(teacher.bio);
  const spoken = member.form?.languages ?? [], levels = member.form?.teachingLevels ?? [];
  const reviews = Number(teacher.rating_count) || 0;
  const facts: [string, string][] = [
    ['가입일', adminDisplay('created_at', profile.created_at)],
    ['최근 로그인', adminDisplay('last_sign_in_at', member.lastSignInAt)],
    ['국가', isCountryCode(country) ? countryName(country, 'ko') : country || '—'],
    ['시간대', member.form?.timeZone?.replaceAll('_', ' ') || '—'],
    ['수업 상품', member.lessons + '개'],
    ['평점', reviews ? Number(teacher.rating_avg).toFixed(1) + ' · 리뷰 ' + reviews + '개' : '리뷰 없음'],
  ];
  return <div className="space-y-4">
    <div className="flex flex-col gap-4 rounded-xl bg-slate-50 p-4 sm:flex-row">
      <TeacherImage name={name || '쌤'} avatarUrl={text(profile.avatar_url) || null} avatarIsGenerated={profile.avatar_is_generated === true} specialties={specialties} className="h-36 w-28 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p translate="no" className="break-words text-xl font-bold">{name}</p>
          {status && <span className={'rounded-full px-2.5 py-1 text-xs font-bold ' + (STATUS_TONE[status] ?? 'bg-slate-200 text-slate-700')}>{adminDisplay('status', status)}</span>}
          {!text(profile.avatar_url) && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-xs font-semibold text-amber-800">사진 없음</span>}
        </div>
        <p className="mt-1 break-all text-sm text-slate-600">{member.email}</p>
        {headline && <p translate="no" className="mt-2 break-words text-sm font-semibold text-slate-800">{headline}</p>}
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 lg:grid-cols-3">{facts.map(([label, value]) => <div key={label} className="min-w-0">
          <dt className="text-xs text-slate-500">{label}</dt><dd className="break-words text-sm font-medium text-slate-900">{value}</dd></div>)}</dl>
      </div>
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      <Block title="소개">
        <Answer label="한 줄 소개" empty={!headline}><span translate="no">{headline}</span></Answer>
        <Answer label="자기소개" empty={!bio}><span translate="no" className="whitespace-pre-wrap">{bio}</span></Answer>
        <Answer label="소개 영상">{video.startsWith('https://')
          ? <a href={video} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-primary underline">{video}</a> : '없음 (선택 항목)'}</Answer>
      </Block>
      <div className="space-y-4">
        <Block title="수업 정원"><LessonCapacitySetting teacherId={String(profile.id)} /></Block>
        <Block title="수업">
          <Answer label="지도 레벨" empty={!levels.length}><Chips items={levels} /></Answer>
          <Answer label="전문 분야" empty={!specialties.length}><Chips items={specialties} /></Answer>
          <div className="grid grid-cols-2 gap-3">
            <Answer label="교육 경력" empty={years === null}>{years !== null && (YEARS[years] ?? years + '년')}</Answer>
            <Answer label="온라인 수업 경험" empty={online === null}>{online ? '있음' : '처음'}</Answer>
          </div>
        </Block>
        <Block title="언어">
          <Answer label="사용 언어와 수준" empty={!spoken.length}><ul className="space-y-1">{spoken.map(item => <li key={item.language}>
            <strong>{languages[item.language as keyof typeof languages] ?? item.language}</strong> · {proficiency[item.level as keyof typeof proficiency] ?? item.level}</li>)}</ul></Answer>
        </Block>
        <Block title="신청·동의">
          <div className="grid grid-cols-2 gap-3">
            <Answer label="신청일">{adminDisplay('submitted_at', application.submitted_at)}</Answer>
            <Answer label="최근 심사일">{adminDisplay('reviewed_at', application.reviewed_at)}</Answer>
            <Answer label="약관 동의" empty={!application.terms_agreed_at}>{adminDisplay('terms_agreed_at', application.terms_agreed_at)}</Answer>
            <Answer label="프로필 공개 동의" empty={!application.media_consent_at}>{adminDisplay('media_consent_at', application.media_consent_at)}</Answer>
          </div>
        </Block>
      </div>
    </div>
  </div>;
}
