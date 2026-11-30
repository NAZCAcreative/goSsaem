'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { showError, showWarning } from '@/components/shared/AlertDialog';

import { PageLoading } from '@/components/shared/PageLoading';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { showToast } from '@/components/shared/Toast';
import { getStudentProfileForEdit } from '@/lib/queries/studentProfile';
import { flagMode, isCountryCode, suggestedCountry, type FlagMode } from '@/lib/profile-flag';
import { ProfileFlagPicker } from '@/components/features/ProfileFlagPicker';
import { saveStudentProfile } from './actions';
import { useAuthStore } from '@/stores/auth-store';
import type { LanguageLevel } from '@/types';

const LEVEL_OPTIONS: { value: LanguageLevel; label: string }[] = [
  { value: 'beginner', label: '입문' },
  { value: 'elementary', label: '초급' },
  { value: 'intermediate', label: '중급' },
  { value: 'advanced', label: '고급' },
  { value: 'topik1', label: 'TOPIK I' },
  { value: 'topik2', label: 'TOPIK II' },
];

const LANGUAGE_OPTIONS = [
  { value: 'en', label: '영어' },
  { value: 'zh', label: '중국어' },
  { value: 'ja', label: '일본어' },
  { value: 'es', label: '스페인어' },
  { value: 'vi', label: '베트남어' },
  { value: 'th', label: '태국어' },
  { value: 'fr', label: '프랑스어' },
  { value: 'de', label: '독일어' },
  { value: 'other', label: '기타' },
];

export default function StudentProfileEditPage() {
  const owner = useAuthStore((s) => s.user?.id);
  const isHydrated = useAuthStore((s) => s.isHydrated);
  if (!isHydrated) return <PageLoading />;
  if (!owner) return <UiCopy><main className="mx-auto max-w-5xl p-6"><Link className="text-primary" href="/login?role=student&next=%2Fstudent%2Fprofile%2Fedit">로그인하고 프로필 수정하기</Link></main></UiCopy>;
  return <StudentProfileForm key={owner} owner={owner} />;
}

function StudentProfileForm({ owner }: { owner: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [koreanLevel, setKoreanLevel] = useState<LanguageLevel>('beginner');
  const [nativeLanguage, setNativeLanguage] = useState('');
  const [mode, setMode] = useState<FlagMode>('country');
  const [country, setCountry] = useState('');

  useEffect(() => {
    let cancelled = false;
    getStudentProfileForEdit(owner)
      .then((profile) => {
        if (cancelled) return;
        setName(profile.name);
        setKoreanLevel(profile.koreanLevel);
        setNativeLanguage(profile.nativeLanguage ?? '');
        setMode(flagMode(profile.displayFlag));
        setCountry(profile.country ?? (isCountryCode(profile.displayFlag) ? profile.displayFlag :
          profile.displayFlag ? '' : suggestedCountry(navigator.languages)));
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [owner]);

  useEffect(() => {
    if (status === 'ready' && window.location.hash === '#profile-flag') document.getElementById('profile-flag')?.scrollIntoView({ block: 'center' });
  }, [status]);

  const handleSave = async () => {
    if (saving || status !== 'ready') return;
    if (!name.trim()) {
      showWarning('이름을 입력해주세요');
      return;
    }
    if (mode === 'country' && !country) {
      showWarning('공개할 국가·지역을 선택해주세요.');
      return;
    }
    setSaving(true);
    try {
      const saved = await saveStudentProfile({ owner, name: name.trim(), koreanLevel, nativeLanguage: nativeLanguage || null, flagMode: mode, country: country || null });
      if (useAuthStore.getState().user?.id !== owner) return;
      if (!saved) throw new Error('저장 실패');
      useAuthStore.setState(state => state.user?.id === owner ? {
        user: { ...state.user, name: name.trim(), koreanLevel, nativeLanguage: nativeLanguage || undefined, displayFlag: mode === 'country' ? country : mode },
      } : {});
      showToast('프로필 정보가 저장되었습니다');
      router.push('/student/profile');
    } catch {
      showError('프로필 저장에 실패했습니다');
    } finally {
      setSaving(false);
    }
  };

  if (status === 'loading') return <PageLoading />;
  if (status === 'error') return <UiCopy><main className="mx-auto max-w-5xl p-6">
    <p role="alert">프로필 정보를 불러오지 못했습니다.</p>
    <button className="min-h-11 font-semibold text-primary" onClick={() => window.location.reload()}>다시 불러오기</button>
  </main></UiCopy>;

  return (
    <UiCopy><main className="mx-auto min-h-screen w-full max-w-5xl bg-background px-container-margin pb-32 pt-stack-lg font-body-md text-on-background">
      <Link href="/student/profile/matching" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-5"><span><strong className="block text-sm text-on-surface">언어·성향·맞춤 추천 설정</strong><span className="mt-1 block text-xs text-on-surface-variant">언어별 레벨, 관심사, 수업 방식과 MBTI를 설정하세요.</span></span><span className="text-sm font-semibold text-primary">설정하기 →</span></Link>
      <div className="mb-stack-lg flex h-16 items-center justify-between">
        <Link href="/student/profile" className="flex items-center text-on-surface transition-opacity hover:opacity-80 active:scale-[0.98]" aria-label="뒤로가기">
          <span className="material-symbols-outlined">arrow_back_ios</span>
        </Link>
        <h1 className="font-headline-lg text-headline-lg font-bold text-primary">내 정보 관리</h1>
        <div className="w-10" />
      </div>

      <form className="grid gap-6 lg:grid-cols-2" onSubmit={event => { event.preventDefault(); void handleSave(); }}>
        <Field label="이름">
          <input
            className="h-12 w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-4 text-body-lg transition-all focus:border-primary focus:ring-1 focus:ring-primary"
            placeholder="이름을 입력하세요"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>

        <Field label="모국어">
          <select
            className="h-12 w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-4 text-body-lg transition-all focus:border-primary focus:ring-1 focus:ring-primary"
            value={nativeLanguage}
            onChange={(event) => setNativeLanguage(event.target.value)}
          >
            <option value="">선택 안 함</option>
            {LANGUAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>

        <Field label="한국어 학습 레벨">
          <div className="flex flex-wrap gap-2">
            {LEVEL_OPTIONS.map((option) => {
              const active = koreanLevel === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setKoreanLevel(option.value)}
                  aria-pressed={active}
                  className={`rounded-lg px-4 py-2 font-label-sm text-label-sm font-semibold transition-all ${
                    active
                      ? 'border border-primary/20 bg-primary-container text-on-primary-container'
                      : 'border border-transparent bg-surface-container-high text-on-surface-variant hover:border-primary/30'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </Field>

        <ProfileFlagPicker name={name} mode={mode} country={country} onMode={setMode} onCountry={setCountry} disabled={saving} />
        <div className="pt-4 lg:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="block h-14 w-full rounded-xl primary-gradient-btn py-3.5 text-center font-headline-md text-headline-md font-bold text-white shadow-sm transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-60"
          >
            {saving ? '저장 중...' : '저장하기'}
          </button>
        </div>
      </form>
    </main></UiCopy>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <UiCopy><section className="space-y-2">
      <label className="block px-1 font-headline-md text-label-lg font-semibold text-on-surface-variant">{label}</label>
      {children}
    </section></UiCopy>
  );
}
