'use client';
import { useUiLanguage } from '@/lib/i18n/language';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { showError, showWarning } from '@/components/shared/AlertDialog';

import { PageLoading } from '@/components/shared/PageLoading';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { showToast } from '@/components/shared/Toast';
import { getTeacherDetail, updateTeacherProfileForm } from '@/lib/queries/teachers';
import { useAuthStore } from '@/stores/auth-store';
import { TeacherImage } from '@/components/shared/LearningImage';
import {PortraitCrop} from '@/components/features/teacher/PortraitCrop';
import {createClient} from '@/lib/supabase/client';
import { uploadTeacherPortrait } from '@/lib/queries/teacherPortraits';
import { getMyTeacherApplication } from '@/lib/queries/teacherApplications';

const SPECIALTY_OPTIONS = ['TOPIK', '회화', '비즈니스 한국어', '발음 교정', '문화/K-Pop'];

export default function TeacherProfileEditPage() { return <Suspense fallback={<PageLoading />}><TeacherProfileEditContent /></Suspense>; }
function TeacherProfileEditContent() {
  const { t } = useUiLanguage();
  const searchParams = useSearchParams();
  const returnHref = searchParams.get('from') === 'application' ? '/teacher/apply' : '/teacher/profile';
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const profileId = user?.id;
  const isHydrated = useAuthStore((s) => s.isHydrated);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photo,setPhoto]=useState<File|null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarIsGenerated, setAvatarIsGenerated] = useState(false);
  const [name, setName] = useState('');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!isHydrated) return;
    if (!profileId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setLoadError(false);

    getMyTeacherApplication().then(() => getTeacherDetail(profileId))
      .then((detail) => {
        if (cancelled) return;
        if (!detail) throw new Error('프로필을 찾을 수 없습니다.');
        setName(detail.name);
        setHeadline(detail.headline ?? '');
        setAvatarUrl(detail.avatarUrl);
        setAvatarIsGenerated(detail.avatarIsGenerated);
        setBio(detail.bio ?? '');
        setSpecialties(detail.specialties);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [profileId, isHydrated, revision]);

  const toggleSpecialty = (label: string) => {
    setSpecialties((prev) => (prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]));
  };

  const [draftReady,setDraftReady]=useState('');
  useEffect(()=>{
    if(!profileId||loading||loadError)return;
    try{const raw=sessionStorage.getItem('basic-profile:'+profileId);if(raw){const saved=JSON.parse(raw);if(typeof saved.name==='string'&&typeof saved.bio==='string'&&typeof saved.headline==='string'&&Array.isArray(saved.specialties)){setName(saved.name);setHeadline(saved.headline);setBio(saved.bio);setSpecialties(saved.specialties)}}}catch{}
    setDraftReady(profileId);
  },[profileId,loading,loadError]);
  useEffect(()=>{
    if(!profileId||draftReady!==profileId||loading||loadError)return;
    try{sessionStorage.setItem('basic-profile:'+profileId,JSON.stringify({name,headline,bio,specialties}))}catch{}
  },[name,headline,bio,specialties,draftReady,profileId,loading,loadError]);
  const [suggestion,setSuggestion]=useState('');
  const suggest=()=>setSuggestion(specialties.length?t(`Let's talk about ${specialties.slice(0,3).join(', ')}.`, specialties.slice(0,3).join(' · ')+'에 대해 함께 이야기해요.'):'');
  const handleSave = async () => {
    if (!user || uploading || saving || loading || loadError) return;
    if (!name.trim()) {
      showWarning('이름을 입력해주세요');
      return;
    }
    setSaving(true);
    try {
      await updateTeacherProfileForm(user.id, { name: name.trim(), headline: headline.trim(), bio, specialties });
      try{sessionStorage.removeItem('basic-profile:'+user.id)}catch{}
      showToast('프로필 정보가 저장되었습니다');
      router.push(returnHref);
    } catch {
      showError('프로필 저장에 실패했습니다');
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (file: File) => {
    if (!user || uploading || saving) return;
    setUploading(true);
    try {
      const url = await uploadTeacherPortrait(user.id, file);
      setPhoto(null);setAvatarUrl(url);
      setAvatarIsGenerated(false);
      showToast('프로필 사진이 저장되었습니다');
      await useAuthStore.getState().fetchMe().catch(() => undefined);
    } catch (error) {
      showError(error instanceof Error ? error.message : '사진 업로드에 실패했습니다');
    } finally {
      setUploading(false);
    }
  };

  if (loading) return <PageLoading />;
  if (loadError) return <UiCopy><main className="mx-auto max-w-3xl p-6"><p role="alert">소개 정보를 불러오지 못했습니다. 다시 불러온 후 작성해주세요.</p><button onClick={() => setRevision(value => value + 1)} className="min-h-12 text-primary"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">refresh</span>다시 불러오기</button></main></UiCopy>;

  return (
    <UiCopy><main className="mx-auto min-h-screen w-full max-w-5xl bg-background px-container-margin pb-32 pt-stack-lg font-body-md text-on-background">
      <Link href="/teacher/profile/matching" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-5"><span><strong className="block text-sm text-on-surface">수업 방식·관심사 설정</strong><span className="mt-1 block text-xs text-on-surface-variant">관심사와 수업 방식을 적어 두면 잘 맞는 학생에게 추천됩니다.</span></span><span className="text-sm font-semibold text-primary">설정하기 →</span></Link>
      <div className="mb-stack-lg flex h-16 items-center justify-between">
        <Link href={returnHref} className="flex items-center text-on-surface transition-opacity hover:opacity-80 active:scale-[0.98]" aria-label="뒤로가기">
          <span className="material-symbols-outlined">arrow_back_ios</span>
        </Link>
        <h1 className="font-headline-lg text-headline-lg text-on-surface">소개 고치기</h1>
        <div className="w-10" />
      </div>

      <form className="mt-8 grid gap-6 lg:grid-cols-2" onSubmit={(event) => event.preventDefault()}>
        <label className="block lg:col-span-2 font-label-lg">한 줄 소개
          <input maxLength={160} value={headline} onChange={event => setHeadline(event.target.value)} placeholder="어떤 학습자를 어떻게 돕는 쌤인가요?" className="mt-2 w-full rounded-lg border border-outline-variant/30 bg-surface-container-lowest px-4 py-3" />
        </label>
        <div className="space-y-2 lg:col-span-2"><p className="text-sm text-on-surface-variant">{headline.length}자 · 80자 안팎 권장</p>
          {headline.trim() && <p className="rounded-xl bg-surface-container-low p-4"><strong><span translate="no">{name}</span>{t('', ' 쌤')}</strong> · <span translate="no">{headline}</span></p>}
          {specialties.length>0 && <button type="button" className="min-h-11 text-sm text-primary" onClick={suggest}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">edit_note</span>선택한 전문 분야로 소개 예시 보기</button>}
          {suggestion && <div className="rounded-lg border p-3"><p>{suggestion}</p><button type="button" className="min-h-11 text-primary" onClick={()=>{setHeadline(suggestion);setSuggestion('')}}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">edit</span>편집란에 사용</button></div>}
        </div>
        <section className="flex flex-wrap items-center gap-5 rounded-xl border border-outline-variant bg-surface-container-lowest p-5 lg:col-span-2">
          <TeacherImage name={name || '나의'} avatarUrl={avatarUrl} avatarIsGenerated={avatarIsGenerated} className="h-40 w-32 shrink-0 rounded-xl" />
          <div className="min-w-0 space-y-2">
            <label htmlFor="teacher-portrait" className="block font-headline-md font-semibold text-on-surface">프로필 사진</label>
            <p className="text-sm text-on-surface-variant">얼굴이 잘 보이는 사진을 선택해주세요. JPG·PNG·WebP, 최대 5MB</p>
            <label htmlFor="teacher-portrait" className={`inline-flex min-h-11 w-fit cursor-pointer items-center rounded-lg border border-primary/40 bg-primary/10 px-4 text-sm font-semibold text-primary focus-within:ring-2 focus-within:ring-primary ${!user || uploading || saving ? 'pointer-events-none opacity-50' : ''}`}>
              <span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 text-[20px]">add_a_photo</span>사진 고르기
              <input
              id="teacher-portrait"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={!user || uploading || saving}
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if(!file)return; if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5242880){showError('5MB 이하 JPG·PNG·WebP 사진을 선택해주세요.');return}setPhoto(file);
              }}
            />
            </label>
            {photo && <PortraitCrop key={photo.name+photo.lastModified} file={photo} busy={uploading} onCancel={()=>setPhoto(null)} onSave={handlePhotoUpload}/>}
            {avatarUrl && !photo && <button type="button" disabled={uploading||saving} className="min-h-11 text-sm underline" onClick={async()=>{
              if(!user)return;setUploading(true);
              try{const db=createClient();const result=await db.from('profiles').update({avatar_url:null,avatar_is_generated:false}).eq('id',user.id).eq('avatar_url',avatarUrl).select('id').single();if(result.error)throw result.error;
                const path=new URL(avatarUrl,window.location.origin).pathname.split('/teacher-portraits/')[1];
                if(path?.startsWith(user.id+'/'))await db.storage.from('teacher-portraits').remove([path]);
                setAvatarUrl(null);setAvatarIsGenerated(false);await useAuthStore.getState().fetchMe();
              }catch{showError('사진 삭제 상태를 확인해주세요.')}finally{setUploading(false)}
            }}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">delete</span>사진 삭제</button>}
            <p role="status" className="text-xs text-on-surface-variant">{uploading ? '사진을 저장하고 있어요...' : '미리보기에서 위치를 조절하고 적용하세요.'}</p>
          </div>
        </section>
        <Field label="이름">
          <input
            className="h-12 w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-4 text-body-lg transition-all focus:border-primary focus:ring-1 focus:ring-primary"
            placeholder="이름을 입력하세요"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>

        <Field label="전문 분야">
          <div className="flex flex-wrap gap-2">
            {SPECIALTY_OPTIONS.map((label) => {
              const active = specialties.includes(label);
              return (
                <button
                  key={label}
                  onClick={() => toggleSpecialty(label)}
                  aria-pressed={active}
                  className={`rounded-lg px-4 py-2 font-label-sm text-label-sm font-semibold transition-all ${
                    active
                      ? 'border border-primary/20 bg-primary-container text-on-primary-container'
                      : 'border border-transparent bg-surface-container-high text-on-surface-variant hover:border-primary/30'
                  }`}
                  type="button"
                >
                  {label}
                </button>
              );
            })}
          </div>
        </Field>

        <Field label="자기소개 (최대 500자)">
          <textarea
            className="w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-4 text-body-md leading-relaxed transition-all focus:border-primary focus:ring-1 focus:ring-primary"
            placeholder="학생들에게 본인을 소개해주세요."
            rows={6}
            maxLength={500}
            value={bio}
            onChange={(event) => setBio(event.target.value)}
          />
          <div className="px-1 text-right">
            <span className="text-xs font-medium text-on-surface-variant">{bio.length} / 500</span>
          </div>
        </Field>

        <div className="pt-4 lg:col-span-2">
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || uploading}
            className="block h-14 w-full rounded-xl primary-gradient-btn py-3.5 text-center font-headline-md text-headline-md font-bold text-white shadow-sm transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-60"
          >
            <span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">save</span>{saving ? '저장 중...' : '저장하기'}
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
