'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { showError } from '@/components/shared/AlertDialog';
import { TeacherImage } from '@/components/shared/LearningImage';
import { useUiLanguage } from '@/lib/i18n/language';
import { countryCodes, countryName, countryOptions, isCountryCode, suggestedCountry } from '@/lib/profile-flag';
import { languages as languageNames, matchingOptions, proficiency } from '@/lib/queries/matching';
import { CREDENTIALS, saveTeacherApplicationForm, submitTeacherApplication, type TeacherApplicationAnswers, type TeacherApplicationData,
  type TeacherApplicationForm } from '@/lib/queries/teacherApplications';
import { uploadTeacherPortrait } from '@/lib/queries/teacherPortraits';
import { useAuthStore } from '@/stores/auth-store';
import { CredentialSection } from './CredentialSection';
import { IdentitySection } from './IdentitySection';
import { PortraitCrop } from './PortraitCrop';

const SPECIALTIES = ['회화', 'TOPIK', '비즈니스 한국어', '발음 교정', '문법·쓰기', '아동·청소년', '문화/K-Pop'];
/** Years of teaching, as the numbers that are stored and the words that are shown. */
const YEARS: [number, string, string][] = [[0, 'Under a year', '1년 미만'], [1, '1 year', '1년'], [2, '2 years', '2년'], [3, '3–4 years', '3~4년'], [5, '5–6 years', '5~6년'], [7, '7–9 years', '7~9년'], [10, '10 years or more', '10년 이상']];
const KOREAN_LEVELS = ['native', 'C2', 'C1', 'B2'];
const OTHER_LEVELS = ['A2', 'B1', 'B2', 'C1', 'C2', 'native'];
const LANGUAGE_EN: Record<string, string> = { ko: 'Korean', en: 'English', zh: 'Chinese', ja: 'Japanese', es: 'Spanish', vi: 'Vietnamese', th: 'Thai', fr: 'French', de: 'German', ru: 'Russian' };
const LEVEL_EN: Record<string, string> = { A1: 'A1 · Beginner', A2: 'A2 · Elementary', B1: 'B1 · Intermediate', B2: 'B2 · Upper intermediate', C1: 'C1 · Advanced', C2: 'C2 · Proficient', native: 'Native' };
const TEACHING_EN: Record<string, string> = { 입문: 'Starter', 초급: 'Beginner', 중급: 'Intermediate', 고급: 'Advanced' };
const SPECIALTY_EN: Record<string, string> = { 회화: 'Conversation', TOPIK: 'TOPIK', '비즈니스 한국어': 'Business Korean', '발음 교정': 'Pronunciation', '문법·쓰기': 'Grammar & writing', '아동·청소년': 'Children & teens', '문화/K-Pop': 'Culture & K-pop' };

const field = 'min-h-12 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-4 text-base focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary';
const chip = (on: boolean) => 'min-h-11 rounded-lg px-4 text-sm font-semibold transition-colors ' +
  (on ? 'bg-primary text-on-primary' : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest');

/** What each step still needs, in the teacher's words. An empty list means the step is done. */
function gaps(form: TeacherApplicationForm, t: (en: string, ko: string) => string): string[][] {
  const need = (missing: boolean, en: string, ko: string) => missing ? [t(en, ko)] : [];
  return [
    [...need(!form.name.trim(), 'Name', '이름'), ...need(!form.avatarUrl, 'Profile photo', '프로필 사진'), ...need(!isCountryCode(form.country), 'Country', '거주 국가'), ...need(!form.timeZone, 'Time zone', '시간대')],
    need(!form.languages.some(item => item.language === 'ko'), 'Your Korean level', '한국어 수준'),
    [...need(!form.teachingLevels.length, 'Levels you teach', '지도 레벨'), ...need(!form.specialties.length, 'Specialties', '전문 분야'),
      ...need(form.yearsExperience === null, 'Teaching experience', '교육 경력'), ...need(form.onlineExperience === null, 'Online teaching', '온라인 수업 경험')],
    [...need(!form.headline.trim(), 'One-line introduction', '한 줄 소개'), ...need(form.bio.trim().length < 30, 'About you (30 characters or more)', '자기소개(30자 이상)')],
    [],
  ];
}

/**
 * The teacher application: five short steps and a last look before sending. Most answers are one tap.
 * Each step is saved as the teacher leaves it, so the form can be closed and picked up again where it stopped.
 */
export function ApplicationWizard({ initial, onSubmitted }: { initial: TeacherApplicationForm; onSubmitted: (application: TeacherApplicationData) => void }) {
  const { t, lang } = useUiLanguage();
  const teacher = useAuthStore(state => state.user?.id) ?? '';
  const ko = lang === 'ko';
  const [form, setForm] = useState<TeacherApplicationForm>(() => ({
    ...initial,
    // Guessed from the browser so most teachers only confirm them.
    country: initial.country || suggestedCountry(typeof navigator === 'undefined' ? [] : navigator.languages) || '',
    timeZone: initial.timeZone && initial.country ? initial.timeZone : (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return initial.timeZone || 'Asia/Seoul'; } })(),
  }));
  const missing = gaps(form, t);
  const steps = [t('Basics', '기본 정보'), t('Languages', '언어'), t('Teaching', '수업'), t('About you', '소개'), t('Badges', '인증'), t('Send', '확인·제출')];
  // Picked up at the first step that still needs something.
  const [step, setStep] = useState(() => { const first = gaps(initial, t).findIndex(list => list.length); return first < 0 ? 5 : first; });
  const [saving, setSaving] = useState(false), [problem, setProblem] = useState('');
  const [photo, setPhoto] = useState<File | null>(null), [uploading, setUploading] = useState(false);
  const zones = useMemo(() => {
    let all: string[] = [];
    try { all = Intl.supportedValuesOf('timeZone'); } catch { /* An older browser: the detected zone alone. */ }
    return all.includes(form.timeZone) || !form.timeZone ? all : [form.timeZone, ...all];
  }, [form.timeZone]);
  const countries = useMemo(() => countryCodes.filter(code => countryOptions[ko ? 'ko' : 'en'][code])
    .sort((a, b) => countryName(a, ko ? 'ko' : 'en').localeCompare(countryName(b, ko ? 'ko' : 'en'), ko ? 'ko' : 'en')), [ko]);
  const set = (patch: Partial<TeacherApplicationForm>) => { setForm(now => ({ ...now, ...patch })); setProblem(''); };
  const toggle = (list: string[], item: string) => list.includes(item) ? list.filter(other => other !== item) : [...list, item];

  /** The answers of one step, as they are saved. */
  function answers(index: number): TeacherApplicationAnswers {
    if (index === 0) return { name: form.name.trim(), ...(isCountryCode(form.country) ? { country: form.country } : {}), ...(form.timeZone ? { timeZone: form.timeZone } : {}) };
    if (index === 1) return { languages: form.languages };
    if (index === 2) return { teachingLevels: form.teachingLevels, specialties: form.specialties,
      ...(form.yearsExperience === null ? {} : { yearsExperience: form.yearsExperience }), ...(form.onlineExperience === null ? {} : { onlineExperience: form.onlineExperience }) };
    if (index === 3) return { headline: form.headline.trim(), bio: form.bio.trim(), introVideoUrl: form.introVideoUrl.trim() };
    if (index === 5) return { termsAgreed: form.termsAgreed, mediaConsent: form.mediaConsent };
    return {};
  }
  /** Saves the step being left. False when it could not be saved: the teacher stays and sees why. */
  async function keep(index: number) {
    const data = answers(index);
    if (!Object.keys(data).length || (index === 0 && !data.name)) return true;
    setSaving(true); setProblem('');
    try {
      const saved = await saveTeacherApplicationForm(data);
      setForm(now => ({ ...now, status: saved.status, feedback: saved.feedback, updated_at: saved.updated_at, credentials: saved.credentials }));
      return true;
    } catch (error) {
      setProblem(error instanceof Error ? error.message : t('It could not be saved. Try again.', '저장하지 못했습니다. 다시 시도해주세요.'));
      return false;
    } finally { setSaving(false); }
  }
  async function go(next: number) {
    if (saving || next === step) return;
    // Going forward needs the step complete; going back never does.
    if (next > step && missing.slice(step, next).some(list => list.length)) {
      const first = missing.findIndex((list, index) => index >= step && list.length);
      if (first !== step) { if (!await keep(step)) return; setStep(first); }
      setProblem(t('Still needed: ', '아직 필요해요: ') + missing[first].join(', '));
      return;
    }
    if (await keep(step)) { setStep(next); window.scrollTo({ top: 0 }); }
  }
  async function send() {
    if (saving || !form.termsAgreed || !form.mediaConsent) return;
    setSaving(true); setProblem('');
    try {
      const saved = await saveTeacherApplicationForm({ termsAgreed: true, mediaConsent: true });
      onSubmitted(await submitTeacherApplication(saved.updated_at));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : t('The application was not sent. Try again.', '신청하지 못했습니다. 다시 시도해주세요.'));
    } finally { setSaving(false); }
  }
  async function savePhoto(file: File) {
    if (!teacher || uploading) return;
    setUploading(true);
    try {
      const url = await uploadTeacherPortrait(teacher, file);
      setPhoto(null); set({ avatarUrl: url, avatarIsGenerated: false });
      await useAuthStore.getState().fetchMe().catch(() => undefined);
    } catch (error) { showError(error instanceof Error ? error.message : '사진 업로드에 실패했습니다'); }
    finally { setUploading(false); }
  }

  const korean = form.languages.find(item => item.language === 'ko')?.level;
  const setLanguage = (language: string, level?: string) => set({ languages: level
    ? [...form.languages.filter(item => item.language !== language), { language, level }].sort((a, b) => (a.language === 'ko' ? -1 : b.language === 'ko' ? 1 : 0))
    : form.languages.filter(item => item.language !== language) });
  const languageLabel = (code: string) => ko ? languageNames[code as keyof typeof languageNames] : LANGUAGE_EN[code];
  const levelLabel = (code: string) => ko ? proficiency[code as keyof typeof proficiency] : LEVEL_EN[code];
  const years = YEARS.find(([value]) => value === form.yearsExperience);
  const sample = t('Hello! I have taught Korean for 3 years, mostly conversation for beginners. My lessons start from what you want to say today, and I correct gently so you keep talking.',
    '안녕하세요! 3년 동안 초급 학습자에게 회화를 가르쳐 왔어요. 오늘 하고 싶은 말에서 수업을 시작하고, 말이 끊기지 않도록 부드럽게 고쳐 드려요.');

  return <div className="space-y-6">
    <nav aria-label={t('Application steps', '신청 단계')}>
      <p className="text-sm font-semibold text-primary">{step < 5 ? t(`Step ${step + 1} of 5`, `5단계 중 ${step + 1}단계`) : t('Last look', '마지막 확인')} · {steps[step]}</p>
      <ol className="mt-3 grid grid-cols-6 gap-1.5">
        {steps.map((name, index) => {
          const done = index < 5 ? !missing[index].length && index !== step : false;
          return <li key={name}>
            <button type="button" disabled={saving} onClick={() => void go(index)} aria-current={index === step ? 'step' : undefined}
              className="group block w-full text-left disabled:opacity-60">
              <span className={'block h-1.5 rounded-full ' + (index === step ? 'bg-primary' : done ? 'bg-primary/50' : 'bg-surface-container-highest')} />
              <span className={'mt-1.5 hidden items-center gap-1 text-xs sm:flex ' + (index === step ? 'font-semibold text-primary' : 'text-on-surface-variant')}>
                {done && <Check size={12} aria-hidden />}{name}</span>
              <span className="sr-only sm:hidden">{name}</span>
            </button>
          </li>;
        })}
      </ol>
    </nav>

    {form.feedback && form.status !== 'not_applied' && <div className="rounded-lg bg-surface-container-low p-4"><h2 className="font-semibold">{t('A note from the team', '운영자 안내')}</h2>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm" translate="no">{form.feedback}</p></div>}

    {step === 0 && <Step title={t('Tell us who you are', '어떤 쌤인지 알려주세요')} note={t('Students see your name and photo first.', '이름과 사진은 학생이 가장 먼저 보는 정보예요.')}>
      <Field label={t('Name students will call you', '학생에게 보일 이름')}>
        <input className={field} maxLength={40} value={form.name} onChange={event => set({ name: event.target.value })} autoComplete="name" aria-label={t('Name students will call you', '학생에게 보일 이름')} placeholder={t('e.g. Minji', '예: 민지')} />
      </Field>
      <Field label={t('Profile photo', '프로필 사진')}>
        <div className="flex flex-wrap items-center gap-4">
          <TeacherImage name={form.name || '나의'} avatarUrl={form.avatarUrl} avatarIsGenerated={form.avatarIsGenerated} className="h-32 w-24 shrink-0 rounded-xl" />
          <div className="min-w-0 space-y-2">
            <label className={'inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-primary px-4 text-sm font-semibold text-primary ' + (uploading ? 'pointer-events-none opacity-50' : '')}>
              {form.avatarUrl ? t('Change photo', '사진 바꾸기') : t('Choose a photo', '사진 선택')}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5242880) { showError('5MB 이하 JPG·PNG·WebP 사진을 선택해주세요.'); return; }
                setPhoto(file);
              }} />
            </label>
            <p className="text-xs text-on-surface-variant">{t('A clear photo of your face. JPG, PNG or WebP up to 5MB.', '얼굴이 잘 보이는 사진으로 골라주세요. JPG·PNG·WebP, 최대 5MB')}</p>
          </div>
        </div>
        {photo && <PortraitCrop key={photo.name + photo.lastModified} file={photo} busy={uploading} onCancel={() => setPhoto(null)} onSave={savePhoto} />}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t('Country you live in', '거주 국가')}>
          <select className={field} aria-label={t('Country you live in', '거주 국가')} value={form.country} onChange={event => set({ country: event.target.value })}>
            <option value="">{t('Choose', '선택')}</option>
            {countries.map(code => <option key={code} value={code}>{countryName(code, ko ? 'ko' : 'en')}</option>)}
          </select>
        </Field>
        <Field label={t('Time zone', '시간대')} hint={t('Lesson times are shown to you in this zone.', '수업 시간이 이 시간대로 표시돼요.')}>
          <select className={field} aria-label={t('Time zone', '시간대')} value={form.timeZone} onChange={event => set({ timeZone: event.target.value })}>
            {!zones.length && form.timeZone && <option value={form.timeZone}>{form.timeZone}</option>}
            {zones.map(zone => <option key={zone} value={zone}>{zone.replaceAll('_', ' ')}</option>)}
          </select>
        </Field>
      </div>
    </Step>}

    {step === 1 && <Step title={t('Which languages do you use?', '어떤 언어를 쓰시나요?')} note={t('Students look for a teacher who can explain in a language they know.', '학생은 자신이 아는 언어로 설명해 줄 쌤을 찾아요.')}>
      <Field label={t('Your Korean', '한국어 수준')}>
        <Chips label={t('Your Korean', '한국어 수준')} single>
          {KOREAN_LEVELS.map(level => <button key={level} type="button" role="radio" aria-checked={korean === level} className={chip(korean === level)}
            onClick={() => setLanguage('ko', level)}>{level === 'native' ? t('Native speaker', '원어민') : levelLabel(level)}</button>)}
        </Chips>
      </Field>
      <Field label={t('Other languages you can teach in', '수업에서 쓸 수 있는 다른 언어')} hint={t('Choose all that apply. None is fine too.', '해당하는 언어를 모두 골라주세요. 없어도 괜찮아요.')}>
        <Chips label={t('Other languages', '다른 언어')}>
          {Object.keys(languageNames).filter(code => code !== 'ko').map(code => {
            const on = form.languages.some(item => item.language === code);
            return <button key={code} type="button" aria-pressed={on} className={chip(on)} onClick={() => setLanguage(code, on ? undefined : 'B2')}>{languageLabel(code)}</button>;
          })}
        </Chips>
        {form.languages.filter(item => item.language !== 'ko').map(item => <label key={item.language} className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <span className="w-24 font-semibold">{languageLabel(item.language)}</span>
          <select className={field + ' max-w-xs flex-1'} value={item.level} onChange={event => setLanguage(item.language, event.target.value)} aria-label={t(languageLabel(item.language) + ' level', languageLabel(item.language) + ' 수준')}>
            {OTHER_LEVELS.map(level => <option key={level} value={level}>{levelLabel(level)}</option>)}
          </select>
        </label>)}
      </Field>
    </Step>}

    {step === 2 && <Step title={t('What do you teach?', '어떤 수업을 하시나요?')} note={t('These become the filters students search with.', '여기서 고른 내용이 학생 검색 조건이 돼요.')}>
      <Field label={t('Levels you can teach', '가르칠 수 있는 레벨')}>
        <Chips label={t('Levels you can teach', '가르칠 수 있는 레벨')}>
          {matchingOptions.teaching_levels.map(level => <button key={level} type="button" aria-pressed={form.teachingLevels.includes(level)} className={chip(form.teachingLevels.includes(level))}
            onClick={() => set({ teachingLevels: matchingOptions.teaching_levels.filter(item => toggle(form.teachingLevels, level).includes(item)) })}>{ko ? level : TEACHING_EN[level]}</button>)}
        </Chips>
      </Field>
      <Field label={t('Specialties', '전문 분야')}>
        <Chips label={t('Specialties', '전문 분야')}>
          {Array.from(new Set([...SPECIALTIES, ...form.specialties])).map(item => <button key={item} type="button" aria-pressed={form.specialties.includes(item)} className={chip(form.specialties.includes(item))}
            onClick={() => set({ specialties: toggle(form.specialties, item) })}>{ko ? item : SPECIALTY_EN[item] ?? item}</button>)}
        </Chips>
      </Field>
      <Field label={t('Teaching experience', '교육 경력')}>
        <Chips label={t('Teaching experience', '교육 경력')} single>
          {YEARS.map(([value, en, label]) => <button key={value} type="button" role="radio" aria-checked={years?.[0] === value} className={chip(years?.[0] === value)}
            onClick={() => set({ yearsExperience: value })}>{t(en, label)}</button>)}
        </Chips>
      </Field>
      <Field label={t('Have you taught online before?', '온라인 수업을 해 본 적이 있나요?')}>
        <Chips label={t('Online teaching', '온라인 수업 경험')} single>
          {[true, false].map(value => <button key={String(value)} type="button" role="radio" aria-checked={form.onlineExperience === value} className={chip(form.onlineExperience === value)}
            onClick={() => set({ onlineExperience: value })}>{value ? t('Yes', '있어요') : t('Not yet', '아직 없어요')}</button>)}
        </Chips>
      </Field>
    </Step>}

    {step === 3 && <Step title={t('Introduce yourself', '자신을 소개해 주세요')} note={t('This goes on your public profile as written.', '쓴 그대로 공개 프로필에 실려요.')}>
      <Field label={t('One-line introduction', '한 줄 소개')} hint={`${form.headline.length} / 60`}>
        <input className={field} maxLength={60} aria-label={t('One-line introduction', '한 줄 소개')} value={form.headline} onChange={event => set({ headline: event.target.value })} placeholder={t('Who do you help, and how?', '어떤 학습자를 어떻게 돕는 쌤인가요?')} />
      </Field>
      <Field label={t('About you', '자기소개')} hint={`${form.bio.length} / 500 · ${t('30 or more', '30자 이상')}`}>
        <textarea className={field + ' py-3 leading-relaxed'} rows={6} maxLength={500} aria-label={t('About you', '자기소개')} value={form.bio} onChange={event => set({ bio: event.target.value })}
          placeholder={t('Your experience, who your lessons suit, and how a lesson goes.', '경력, 어떤 학생에게 맞는 수업인지, 수업이 어떻게 진행되는지 적어주세요.')} />
        {!form.bio.trim() && <button type="button" className="mt-1 min-h-11 text-sm font-semibold text-primary" onClick={() => set({ bio: sample })}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">edit_note</span>{t('Start from an example', '예시 문장으로 시작하기')}</button>}
      </Field>
      <Field label={t('Introduction video link (optional)', '자기소개 영상 링크 (선택)')} hint={t('About one minute, in a language you teach in. It plays on your profile, in the teacher list and on your lesson pages, and you can change it any time.', '수업할 수 있는 언어로 1분 안팎이면 좋아요. 프로필·쌤 목록·수업 페이지에서 재생되고, 언제든 바꿀 수 있어요.')}>
        <input className={field} type="url" inputMode="url" maxLength={500} aria-label={t('Introduction video link', '자기소개 영상 링크')} value={form.introVideoUrl} onChange={event => set({ introVideoUrl: event.target.value })} placeholder="https://" />
      </Field>
    </Step>}

    {step === 4 && <Step title={t('ID and verified badges', '신분증과 인증 배지')} note={t('Send your ID so the school can check who you are. Badges are optional: a checked credential shows beside your name, and you can add one after you are approved.',
      '학교가 본인을 확인할 수 있도록 신분증을 올려주세요. 배지는 선택 사항이에요. 확인된 자격은 이름 옆에 표시되고, 승인 후에도 추가할 수 있어요.')}>
      <IdentitySection teacher={teacher} />
      <CredentialSection teacher={teacher} credentials={form.credentials} onChange={saved => setForm(now => ({ ...now, credentials: saved.credentials }))} />
    </Step>}

    {step === 5 && <Step title={t('Check and send', '확인하고 신청하기')} note={t('The team reviews what you wrote here. Approval opens your dashboard.', '운영자가 아래 내용을 검토해요. 승인되면 대시보드를 이용할 수 있어요.')}>
      <dl className="divide-y divide-outline-variant/30 rounded-xl border border-outline-variant/40 bg-surface-container-lowest">
        {([
          [0, t('Basics', '기본 정보'), [form.name, isCountryCode(form.country) ? countryName(form.country, ko ? 'ko' : 'en') : '', form.timeZone.replaceAll('_', ' '), form.avatarUrl ? t('Photo added', '사진 등록됨') : ''].filter(Boolean).join(' · ')],
          [1, t('Languages', '언어'), form.languages.map(item => languageLabel(item.language) + ' ' + (item.level === 'native' ? t('native', '원어민') : item.level)).join(' · ')],
          [2, t('Teaching', '수업'), [form.teachingLevels.map(level => ko ? level : TEACHING_EN[level]).join('/'), form.specialties.map(item => ko ? item : SPECIALTY_EN[item] ?? item).join(', '),
            years ? t(years[1], years[2]) : '', form.onlineExperience === null ? '' : form.onlineExperience ? t('Has taught online', '온라인 수업 경험 있음') : t('New to online teaching', '온라인 수업은 처음')].filter(Boolean).join(' · ')],
          [3, t('About you', '소개'), [form.headline, form.bio].filter(Boolean).join('\n')],
          [4, t('Badges', '인증'), form.credentials.length ? form.credentials.map(item => t(CREDENTIALS[item.kind].en, CREDENTIALS[item.kind].ko)).join(', ') : t('None sent (optional)', '올린 증빙 없음 (선택)')],
        ] as [number, string, string][]).map(([index, name, text]) => <div key={name} className="grid gap-1 p-4 sm:grid-cols-[110px_1fr_auto] sm:items-start sm:gap-4">
          <dt className="text-sm font-semibold text-on-surface-variant">{name}</dt>
          <dd className="min-w-0 whitespace-pre-wrap break-words text-sm" translate="no">{text || '—'}
            {missing[index].length > 0 && <span className="mt-1 block font-semibold text-error">{t('Still needed: ', '아직 필요해요: ') + missing[index].join(', ')}</span>}</dd>
          <button type="button" disabled={saving} onClick={() => void go(index)} className="min-h-11 justify-self-start rounded-lg px-3 text-sm font-semibold text-primary hover:bg-primary/5 disabled:opacity-50 sm:justify-self-end"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">edit</span>{t('Edit', '수정')}</button>
        </div>)}
      </dl>
      <div className="space-y-1">
        <Agree checked={form.termsAgreed} onChange={value => set({ termsAgreed: value })}>
          {t('I agree to the ', '')}<a href="/policies" target="_blank" rel="noopener" className="font-semibold text-primary underline">{t('terms and privacy policy', '이용약관과 개인정보 처리방침')}</a>{t('.', '에 동의합니다.')}
        </Agree>
        <Agree checked={form.mediaConsent} onChange={value => set({ mediaConsent: value })}>
          {t('I agree that my name, photo and introduction are shown on my public profile.', '이름·사진·소개가 공개 프로필에 표시되는 것에 동의합니다.')}
        </Agree>
      </div>
    </Step>}

    {problem && <p role="alert" className="rounded-lg bg-error-container p-3 text-sm text-on-error-container">{problem}</p>}
    <div className="flex flex-wrap items-center gap-3">
      {step > 0 && <button type="button" disabled={saving} onClick={() => void go(step - 1)} className="inline-flex min-h-12 items-center gap-1 rounded-lg border border-outline-variant/60 px-4 font-semibold disabled:opacity-50">
        <ChevronLeft size={18} aria-hidden />{t('Back', '이전')}</button>}
      {step < 5 ? <button type="button" disabled={saving || uploading} onClick={() => void go(step + 1)} className="inline-flex min-h-12 flex-1 items-center justify-center gap-1 rounded-lg bg-primary px-6 font-semibold text-on-primary disabled:opacity-50 sm:flex-none">
        {saving ? t('Saving…', '저장 중…') : step === 4 && !form.credentials.length ? t('Skip for now', '나중에 하기') : t('Next', '다음')}<ChevronRight size={18} aria-hidden /></button>
        : <button type="button" disabled={saving || !form.termsAgreed || !form.mediaConsent || missing.some(list => list.length)} onClick={() => void send()}
          className="min-h-12 flex-1 rounded-lg bg-primary px-6 font-semibold text-on-primary disabled:opacity-50 sm:flex-none"><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">send</span>
          {saving ? t('Sending…', '신청 중…') : form.status === 'not_applied' ? t('Send my application', '쌤 신청하기') : t('Send again', '보완 후 재신청')}</button>}
      <p className="w-full text-xs text-on-surface-variant sm:w-auto">{t('Saved at every step. You can close this and carry on later.', '단계마다 저장돼요. 닫았다가 나중에 이어서 쓸 수 있어요.')}</p>
    </div>
  </div>;
}

function Step({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return <section className="space-y-5">
    <div><h2 className="break-keep text-xl font-bold sm:text-2xl">{title}</h2><p className="mt-2 break-keep text-sm leading-relaxed text-on-surface-variant">{note}</p></div>
    {children}
  </section>;
}
/** A question and its answer. The control inside carries the question as its own accessible name. */
function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <div className="space-y-2">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><p className="text-sm font-semibold">{label}</p>{hint && <p className="text-xs text-on-surface-variant">{hint}</p>}</div>
    {children}
  </div>;
}
function Chips({ label, single, children }: { label: string; single?: boolean; children: ReactNode }) {
  return <div role={single ? 'radiogroup' : 'group'} aria-label={label} className="flex flex-wrap gap-2">{children}</div>;
}
function Agree({ checked, onChange, children }: { checked: boolean; onChange: (value: boolean) => void; children: ReactNode }) {
  return <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg py-2 text-sm leading-relaxed">
    <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-primary" /><span>{children}</span>
  </label>;
}
