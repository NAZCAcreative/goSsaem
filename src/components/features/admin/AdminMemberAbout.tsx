'use client';

import { useUiLanguage } from '@/lib/i18n/language';
import { CARD_INTERESTS } from '@/lib/campus/student-card';
import { STATUS_LABELS, type AdminMember } from '@/lib/admin';

const tile = 'flex items-start gap-3 rounded-2xl border p-4 shadow-sm';
const chipIcon = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm';

/**
 * What a member told us about themselves, for the administrators to read at a glance: who they are and where, how
 * they came and when they were last here, why and how they learn, and what they like. What was never filled in is
 * named at the end, so it is plain whether something is missing or simply not shown.
 */
export function AdminMemberAbout({ member }: { member: AdminMember }) {
  const { t, lang } = useUiLanguage();
  const about = member.about ?? {}, profile = member.profile, locale = lang === 'ko' ? 'ko-KR' : 'en-US';
  const when = (value?: string | null) => value ? new Date(value).toLocaleString(locale, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  const named = (kind: 'language' | 'region', code?: string | null) => {
    if (!code) return '';
    try { return new Intl.DisplayNames([locale], { type: kind }).of(kind === 'region' ? code.toUpperCase() : code) ?? code; } catch { return code; }
  };
  const ages: Record<string, string> = { teens: t('Teens', '10대'), twenties: t('Twenties', '20대'), thirties: t('Thirties', '30대'), forties: t('Forties', '40대'), fifties: t('Fifties or older', '50대 이상') };
  const reasons: Record<string, string> = { culture: t('K-pop, dramas and Korean culture', '케이팝·드라마·한국 문화'), travel: t('A trip to Korea', '한국 여행'), work_study: t('Work or study in Korea', '한국에서 일·공부'),
    topik: t('The TOPIK exam', 'TOPIK 시험'), family: t('Korean friends or family', '한국인 친구·가족'), interest: t('Simply likes it', '그냥 좋아서') };
  const methods: Record<string, string> = { apps: t('Language apps', '언어 학습 앱'), videos: t('YouTube and videos', '유튜브·영상'), private: t('One-to-one online lessons', '1:1 온라인 수업'),
    group: t('Group classes', '그룹 수업'), books: t('Books alone', '책으로 혼자'), none: t('Not started yet', '아직 시작 전') };
  const providers: Record<string, string> = { email: t('Email', '이메일'), google: 'Google', apple: 'Apple', kakao: 'Kakao' };
  const speaks: Record<string, string> = { native: t('native', '모국어'), fluent: t('fluent', '유창'), advanced: t('advanced', '고급'), intermediate: t('intermediate', '중급'), beginner: t('beginner', '초급') };
  const love = (key: string) => { const one = CARD_INTERESTS.find(item => item.key === key); return one ? one.icon + ' ' + (lang === 'ko' ? one.ko : one.en) : key; };

  const facts: { key: string; label: string; value: string; icon: string; look: string; tint: string }[] = [
    { key: 'level', label: t('Korean level', '한국어 수준'), value: profile.korean_level ? (STATUS_LABELS[String(profile.korean_level)] ?? String(profile.korean_level)) : '', icon: 'school', look: 'bg-emerald-600', tint: 'border-emerald-200 bg-emerald-50' },
    { key: 'native', label: t('Native language', '모국어'), value: named('language', profile.native_language as string | null), icon: 'translate', look: 'bg-sky-600', tint: 'border-sky-200 bg-sky-50' },
    { key: 'country', label: t('Country', '국가'), value: named('region', about.flagCountry), icon: 'public', look: 'bg-indigo-600', tint: 'border-indigo-200 bg-indigo-50' },
    { key: 'zone', label: t('Time zone', '시간대'), value: about.timeZone ?? '', icon: 'schedule', look: 'bg-amber-500', tint: 'border-amber-200 bg-amber-50' },
    { key: 'gender', label: t('Gender', '성별'), value: about.welcome?.gender === 'm' ? t('Male', '남성') : about.welcome?.gender === 'f' ? t('Female', '여성') : '', icon: 'wc', look: 'bg-violet-600', tint: 'border-violet-200 bg-violet-50' },
    { key: 'age', label: t('Age', '연령대'), value: about.welcome?.ageGroup ? (ages[about.welcome.ageGroup] ?? about.welcome.ageGroup) : '', icon: 'cake', look: 'bg-pink-600', tint: 'border-pink-200 bg-pink-50' },
    { key: 'mbti', label: 'MBTI', value: about.matching?.mbti ?? '', icon: 'psychology', look: 'bg-teal-600', tint: 'border-teal-200 bg-teal-50' },
    { key: 'talk', label: t('Language for messages', '소통 언어'), value: named('language', about.matching?.communicationLanguage) , icon: 'forum', look: 'bg-slate-600', tint: 'border-slate-200 bg-white' },
  ];
  const groups: { key: string; label: string; items: string[]; tone: string }[] = [
    { key: 'reasons', label: t('Why they learn Korean', '한국어를 배우는 이유'), items: (about.welcome?.reasons ?? []).map(one => reasons[one] ?? one), tone: 'bg-emerald-100 text-emerald-900' },
    { key: 'methods', label: t('How they learn now', '지금 공부하는 방법'), items: (about.welcome?.methods ?? []).map(one => methods[one] ?? one), tone: 'bg-sky-100 text-sky-900' },
    { key: 'loves', label: t('What they love about Korea', '한국에서 좋아하는 것 (관심사)'), items: (about.card?.interests ?? []).map(love), tone: 'bg-pink-100 text-pink-900' },
    { key: 'interests', label: t('Hobbies and interests', '취미·관심 분야'), items: about.matching?.interests ?? [], tone: 'bg-violet-100 text-violet-900' },
    { key: 'goals', label: t('Learning goals', '학습 목표'), items: about.matching?.goals ?? [], tone: 'bg-amber-100 text-amber-900' },
    { key: 'styles', label: t('Lesson style they like', '선호하는 수업 방식'), items: about.matching?.styles ?? [], tone: 'bg-teal-100 text-teal-900' },
    { key: 'traits', label: t('Personality', '성향'), items: about.matching?.traits ?? [], tone: 'bg-indigo-100 text-indigo-900' },
    { key: 'languages', label: t('Languages they speak', '사용 언어'), items: (about.matching?.languages ?? []).map(one => named('language', one.language) + (one.level ? ' · ' + (speaks[one.level] ?? one.level) : '')), tone: 'bg-slate-200 text-slate-900' },
  ];
  const words: [string, string, string | undefined][] = [
    [t('Nickname', '닉네임'), 'badge', about.card?.nickname ?? undefined],
    [t('Introduction', '자기소개'), 'chat', about.card?.intro ?? undefined],
    [t('Favourite Korean word', '좋아하는 한국어 단어'), 'favorite', about.card?.favoriteWord ?? undefined],
  ];
  const shownFacts = facts.filter(fact => fact.value), shownGroups = groups.filter(group => group.items.length), shownWords = words.filter(([, , value]) => value);
  const missing = [...facts.filter(fact => !fact.value).map(fact => fact.label), ...groups.filter(group => !group.items.length).map(group => group.label), ...words.filter(([, , value]) => !value).map(([label]) => label)];
  const signIn = (about.providers ?? []).map(one => providers[one] ?? one).join(', ');
  const role = profile.role === 'teacher' ? t('Teacher', '쌤') : profile.role === 'admin' ? t('Admin', '관리자') : t('Student', '학생');
  return <section className="space-y-4" data-member-about="">
    <div className="rounded-2xl bg-gradient-to-br from-primary to-emerald-800 p-5 text-white shadow-md">
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white/20 text-2xl font-extrabold" aria-hidden>{(String(profile.name ?? '').replace(/^\s*\[[^\]]*\]\s*/, '').match(/[\p{L}\p{N}]/u)?.[0] ?? '?').toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2"><span className="truncate text-xl font-extrabold" translate="no">{String(profile.name ?? '')}</span><span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-bold">{role}</span></p>
          <p className="mt-0.5 break-all text-sm text-white/85" translate="no">{member.email}</p>
        </div>
      </div>
      <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
        {([[t('Joined', '가입일'), when(about.joinedAt)], [t('Last sign-in', '최근 로그인'), when(member.lastSignInAt)], [t('Last on the site', '마지막 접속'), when(about.lastSeenAt)], [t('Signs in with', '로그인 방식'), signIn]] as const).map(([label, value]) => <div key={label} className="rounded-xl bg-white/15 px-3 py-2">
          <dt className="text-xs font-semibold text-white/70">{label}</dt><dd className="mt-0.5 font-bold">{value || '—'}</dd>
        </div>)}
      </dl>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-center text-sm">
        {([[t('Bookings', '예약'), member.bookings], [t('Reviews', '리뷰'), member.reviews], [t('Days here, 30 days', '최근 30일 접속일'), about.daysSeen ?? 0]] as const).map(([label, value]) => <div key={label} className="rounded-xl bg-white/15 px-3 py-2">
          <dt className="text-xs font-semibold text-white/70">{label}</dt><dd className="text-xl font-extrabold tabular-nums">{Number(value).toLocaleString()}</dd>
        </div>)}
      </dl>
    </div>
    {shownFacts.length > 0 && <dl className="grid gap-3 sm:grid-cols-2">{shownFacts.map(fact => <div key={fact.key} className={tile + ' ' + fact.tint}>
      <span className={chipIcon + ' ' + fact.look} aria-hidden><span className="material-symbols-outlined text-xl">{fact.icon}</span></span>
      <div className="min-w-0"><dt className="text-xs font-semibold text-slate-500">{fact.label}</dt><dd className="mt-0.5 break-words text-base font-bold text-slate-900">{fact.value}</dd></div>
    </div>)}</dl>}
    {shownWords.length > 0 && <dl className="space-y-3">{shownWords.map(([label, icon, value]) => <div key={label} className={tile + ' border-slate-200 bg-white'}>
      <span className={chipIcon + ' bg-slate-600'} aria-hidden><span className="material-symbols-outlined text-xl">{icon}</span></span>
      <div className="min-w-0"><dt className="text-xs font-semibold text-slate-500">{label}</dt><dd className="mt-0.5 whitespace-pre-wrap break-words text-sm font-semibold leading-relaxed text-slate-900" translate="no">{value}</dd></div>
    </div>)}</dl>}
    {shownGroups.length > 0 && <div className="grid gap-3 sm:grid-cols-2">{shownGroups.map(group => <div key={group.key} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h4 className="text-xs font-semibold text-slate-500">{group.label}</h4>
      <ul className="mt-2 flex flex-wrap gap-1.5">{group.items.map(item => <li key={item} className={'rounded-full px-3 py-1 text-sm font-semibold ' + group.tone}>{item}</li>)}</ul>
    </div>)}</div>}
    {missing.length > 0 && <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500"><b className="font-semibold">{t('Not filled in yet: ', '아직 입력하지 않은 항목: ')}</b>{missing.join(' · ')}</p>}
  </section>;
}
