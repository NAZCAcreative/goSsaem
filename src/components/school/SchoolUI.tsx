'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useUiLanguage as useSchoolLanguage } from '@/lib/i18n/language';
export { useSchoolLanguage };
import { BookOpen, Globe2 } from 'lucide-react';
import { SchoolBrand } from '@/components/shared/SchoolBrand';
export { SchoolBrand } from '@/components/shared/SchoolBrand';
import { useAuthStore } from '@/stores/auth-store';
import './school.css';

export function SchoolLanguageSelect() {
  const { lang, setLang, t } = useSchoolLanguage();
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(true); }, []);
  return <UiCopy><label className="school-language">
    <Globe2 aria-hidden="true" size={17} />
    <select aria-label={t('Language', '언어')} disabled={!ready} value={lang} onChange={e => setLang(e.target.value === 'ko' ? 'ko' : 'en')}>
      <option value="en">English</option><option value="ko" lang="ko">한국어</option>
    </select>
  </label></UiCopy>;
}

export function SchoolTopBar({ compact = false }: { compact?: boolean }) {
  const { t } = useSchoolLanguage();
  const path = usePathname();
  const student = useAuthStore(s => s.isHydrated && s.user?.role === 'student');
  return <UiCopy><header className="school-bar"><div className="school-bar-inner">
    <SchoolBrand href={compact && student ? '/student/dashboard' : '/student'} />
    {!compact && <nav aria-label={t('School navigation', '학교 메뉴')} className="school-links">
      <Link href="/student/search">{t('Find classes', '수업 찾기')}</Link>
      <Link href="/student/teachers">{t('Our teachers', '쌤 찾기')}</Link>
      <Link href="/student/campus" aria-current={path === '/student/campus' ? 'page' : undefined}>{t('Virtual campus', '가상 캠퍼스')}</Link>
    </nav>}
    <div className="school-bar-end"><SchoolLanguageSelect />
      {!compact && <Link className="school-bar-login" href={student ? '/student/dashboard' : '/login?role=student'}>{student ? t('My school', '나의 학교') : t('Log in', '로그인')}</Link>}
    </div>
  </div></header></UiCopy>;
}

export function SchoolHeroArt() {
  const { t } = useSchoolLanguage();
  return <UiCopy><div className="school-art" role="img" aria-label={t(
    'School characters at the gate: Lily from the US, Yuki from Japan, Lucas from Brazil, Emma from the UK, Sofia from France, and the school cat.',
    '학교 정문에 모인 캐릭터들. 미국의 릴리, 일본의 유키, 브라질의 루카스, 영국의 엠마, 프랑스의 소피아와 학교 고양이.',
  )}>
    <Image className="school-art-scene" src="/campus/illustrations/welcome.webp" alt="" fill priority sizes="100vw" />
    <div className="school-art-cast">
      <Image className="school-art-friends" src="/campus/characters/classmates.webp" alt="" width={2172} height={724} sizes="(max-width: 700px) 92vw, 56vw" priority />
      <div className="school-art-names" aria-hidden="true">{[['Lily', 'us'], ['Yuki', 'jp'], ['Lucas', 'br'], ['Emma', 'gb'], ['Sofia', 'fr']].map(([name, country]) =>
        <span key={name}>{name}<svg viewBox="0 0 24 16" focusable="false"><use href={`/campus/icons/classmate-flags.svg#${country}`} /></svg></span>
      )}</div>
    </div>
  </div></UiCopy>;
}

export function SchoolMascot({ className = '' }: { className?: string }) {
  const { t } = useSchoolLanguage();
  return <UiCopy><Image src="/campus/characters/mascot.webp" alt={t('School cat with a graduation cap', '학사모를 쓴 학교 고양이')} width={140} height={140} className={'school-mascot ' + className} /></UiCopy>;
}

export function StudentAvatar({ name, imageUrl }: { name: string; imageUrl?: string | null }) {
  return <UiCopy><span className="school-avatar" aria-label={name}>{imageUrl
    // eslint-disable-next-line @next/next/no-img-element -- Profile photos can be hosted by the user's sign-in provider.
    ? <img src={imageUrl} alt="" /> : name.trim().slice(0, 1)}</span></UiCopy>;
}

type PanelProps = { children: ReactNode; className?: string };
export function SchoolCard({ children, className = '' }: PanelProps) {
  return <section className={'school-card ' + className}>{children}</section>;
}
export function SchoolNotice({ children, className = '' }: PanelProps) {
  return <p className={'school-notice ' + className}>{children}</p>;
}
export function SchoolButton({ href, children, secondary = false }: { href: string; children: ReactNode; secondary?: boolean }) {
  return <Link href={href} className={'school-button' + (secondary ? ' school-button-secondary' : '')}>{children}</Link>;
}
export function SchoolEmptyState({ children }: PanelProps) {
  return <div className="school-state">{children}</div>;
}
export function SchoolLoadingState({ children }: { children?: ReactNode }) {
  const { t } = useSchoolLanguage();
  return <UiCopy><div className="school-state" role="status">{children ?? t('Loading…', '불러오는 중…')}</div></UiCopy>;
}
export function CampusEntranceButton({ room, label, className, available }: {
  room?: string; label?: string; className?: string; available: boolean;
}) {
  const { t } = useSchoolLanguage();
  if (!available) return <UiCopy><SchoolNotice>{t('Preview unavailable', '미리보기 준비 중')}</SchoolNotice></UiCopy>;
  return <UiCopy><Link href={'/student/campus/preview' + (room ? '?room=' + encodeURIComponent(room) : '')}
    className={className || 'school-button'} aria-label={label}>
    {room ? t('Preview', '미리보기') : t('Preview this space', '공간 미리보기')}
    {room && <span aria-hidden="true">↗</span>}
  </Link></UiCopy>;
}

export function ClassPriceCard() {
  const { t } = useSchoolLanguage();
  return <UiCopy><div className="school-price"><BookOpen aria-hidden="true" size={30} strokeWidth={1.5} />
    <div><strong>{t('Korean Basic Class', '기초 한국어 수업')}</strong><span><b>$5</b> / {t('class', '1회')}</span></div>
    <small>{t('Planned price', '출시 예정가')}</small>
  </div></UiCopy>;
}
