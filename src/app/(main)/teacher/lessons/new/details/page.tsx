'use client';
import { coverPreview } from '@/lib/lessonCover';
import { PriceNote } from '@/components/features/teacher/PriceNote';
import { useAllowedLessonCategories } from '@/hooks/useAllowedLessonCategories';
import { useUiLanguage } from '@/lib/i18n/language';
import { weekdayLabel } from '@/lib/i18n/teacher-format';
import { translateUi } from '@/lib/i18n/messages';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { showWarning } from '@/components/shared/AlertDialog';
import { useAlertStore } from '@/stores/alert-store';
import { lessonVideoLink } from '@/lib/lesson-video';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChangeEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLessonDraftKept, useLessonDraftStore } from '@/stores/lesson-draft-store';
import { useLessonConfigStore, DEFAULT_SUPPORTED_LANGUAGES } from '@/stores/lesson-config-store';
import { useLessonConfigLoaded } from '@/lib/lessonConfigSync';
import {
  LESSON_CATEGORIES as DEFAULT_CATEGORIES,
  lessonLevels,
  toggleLessonLevel,
  LESSON_LEVELS as DEFAULT_LEVELS,
  LESSON_LANGUAGES as DEFAULT_LANGUAGES,
} from '@/lib/lessonOptions';

function calculateEndTime(startTime: string, minutes: number): string {
  if (!startTime || !startTime.includes(':')) return '';
  const [h, m] = startTime.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return '';
  const total = h * 60 + m + minutes;
  const newH = Math.floor(total / 60) % 24;
  const newM = total % 60;
  return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`;
}

function getKstDateRange() {
  // Shifted nine hours so the UTC fields read as the Korean calendar date, whatever zone the browser is in.
  const kstTime = new Date(Date.now() + 9 * 60 * 60000);
  const minDate = kstTime.toISOString().slice(0, 10);
  const maxObj = new Date(kstTime);
  maxObj.setUTCDate(maxObj.getUTCDate() + 92); // 최대 약 3개월
  const maxDate = maxObj.toISOString().slice(0, 10);
  return { minDate, maxDate };
}

// 24시간 48개 30분 슬롯 (00:00 ~ 23:30)
const TIME_SLOTS_30MIN = Array.from({ length: 48 }, (_, i) => {
  const h = Math.floor(i / 2);
  const m = (i % 2) * 30;
  const time = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const period = h < 12 ? '오전' : '오후';
  const displayH = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return { value: time, period, displayTime: `${displayH}:${String(m).padStart(2, '0')}` };
});

export default function LessonCreationDetailsPage() {
  const { lang, t } = useUiLanguage();
  const router = useRouter();
  const draftKept = useLessonDraftKept();
  const draft = useLessonDraftStore();
  // The administrators decide how many students a group lesson may take; a new lesson starts at that number.
  const [capacityLimit, setCapacityLimit] = useState<number | null>(null);
  const setDraftField = draft.setField, draftCapacity = draft.capacity, draftChosen = draft.capacityChosen, draftType = draft.type;
  useEffect(() => {
    let live = true;
    void createClient().rpc('lesson_capacity_limit').then(({ data }) => { if (live) setCapacityLimit(typeof data === 'number' && data >= 2 ? data : 2); });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (capacityLimit === null || !draftKept || draftType === '1on1') return;
    // What the teacher chose stays (also after a reload); a number never chosen, or one no longer allowed, becomes the most allowed.
    if (!draftChosen || draftCapacity < 2 || draftCapacity > capacityLimit) { if (draftCapacity !== capacityLimit) setDraftField('capacity', capacityLimit); }
  }, [capacityLimit, draftCapacity, draftChosen, draftKept, draftType, setDraftField]);
  useLessonConfigLoaded();
  const config = useLessonConfigStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const timeSlotsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = timeSlotsRef.current;
    const selected = list?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!list || !selected) return;
    const listBox = list.getBoundingClientRect();
    const selectedBox = selected.getBoundingClientRect();
    // Scroll only the time list; keep the form and dropdown at their current position.
    list.scrollTo({
      top: list.scrollTop + selectedBox.top - listBox.top - (list.clientHeight - selectedBox.height) / 2,
      behavior: 'auto',
    });
  }, [draft.startTime, draft.type]);

  const { minDate, maxDate } = getKstDateRange();

  // 수업 진행 언어 옵션
  const activeLanguages = config.languages.filter((l) => l.isActive).map((l) => l.label);
  const languageOptions = activeLanguages.length > 0 ? activeLanguages : DEFAULT_LANGUAGES;

  // 쌤 가능 언어 / 대응 언어 옵션
  const supportedConfig = config.supportedLanguages || DEFAULT_SUPPORTED_LANGUAGES;
  const activeSupported = supportedConfig.filter((l) => l.isActive).map((l) => l.label);
  const supportedLanguageOptions =
    activeSupported.length > 0 ? activeSupported : DEFAULT_SUPPORTED_LANGUAGES.map((l) => l.label);

  const activeDurations = config.durations.filter((d) => d.isActive);
  const durationOptions =
    activeDurations.length > 0
      ? activeDurations
      : [
          { id: 'd-50', label: '50분 수업', minutes: 50, isActive: true },
          { id: 'd-70', label: '70분 수업', minutes: 70, isActive: true },
        ];

  const activeCategories = config.categories.filter((c) => c.isActive).map((c) => c.label);
  // An administrator may have limited the subjects this teacher opens lessons in; a lesson being edited keeps the subject it has.
  const allowedCategories = useAllowedLessonCategories();
  const offeredCategories = activeCategories.length > 0 ? activeCategories : DEFAULT_CATEGORIES;
  const categoryOptions = allowedCategories ? offeredCategories.filter((one) => allowedCategories.includes(one)).concat(allowedCategories.filter((one) => !offeredCategories.includes(one))) : offeredCategories;

  const activeLevels = config.levels.filter((l) => l.isActive).map((l) => l.label);
  const baseLevels = activeLevels.length > 0 ? activeLevels : DEFAULT_LEVELS;
  // '누구나'가 항상 목록의 맨 앞에 있도록 보장
  const levelOptions = baseLevels.includes('누구나')
    ? ['누구나', ...baseLevels.filter((lvl) => lvl !== '누구나')]
    : ['누구나', ...baseLevels];

  useEffect(() => {
    if (!draft.type) router.replace('/teacher/lessons/new');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.type]);

  // Set default duration, language, capacity, target audience if not set
  useEffect(() => {
    if (!draft.duration) {
      const defaultDur = durationOptions.find((d) => d.isDefault) || durationOptions[0];
      if (defaultDur) draft.setField('duration', String(defaultDur.minutes));
    }
    if (!draft.language) {
      const defaultLang = config.languages.find((l) => l.isDefault)?.label || languageOptions[0] || '한국어';
      draft.setField('language', defaultLang);
    }
    if (!draft.supportedLanguages || draft.supportedLanguages.length === 0) {
      draft.setField('supportedLanguages', ['한국어']);
    }
    if (draft.hasTargetAudience === undefined) {
      draft.setField('hasTargetAudience', true);
    }
    if (draft.hasTargetAudience && !draft.level) {
      draft.setField('level', '누구나');
    }
    // 기본 시작 시간 설정 (비어있으면 14:00으로 설정)
    if (!draft.startTime) {
      draft.setField('startTime', '14:00');
      const mins = Number(draft.duration) || 50;
      draft.setField('endTime', calculateEndTime('14:00', mins));
    } else if (draft.startTime && draft.startTime.includes(':')) {
      const [h, m] = draft.startTime.split(':');
      const numM = Number(m);
      if (numM !== 0 && numM !== 30) {
        const normalizedM = numM < 30 ? '00' : '30';
        const normalizedStart = `${h}:${normalizedM}`;
        draft.setField('startTime', normalizedStart);
        const mins = Number(draft.duration) || 50;
        const computedEnd = calculateEndTime(normalizedStart, mins);
        if (computedEnd) draft.setField('endTime', computedEnd);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!draft.type) return null;

  const handleDurationSelect = (mins: number) => {
    draft.setField('duration', String(mins));
    if (draft.startTime) {
      const computedEnd = calculateEndTime(draft.startTime, mins);
      if (computedEnd) draft.setField('endTime', computedEnd);
    }
  };

  const handleStartTimeChange = (newStartTime: string) => {
    draft.setField('startTime', newStartTime);
    const mins = Number(draft.duration) || 50;
    if (newStartTime && mins > 0) {
      const computedEnd = calculateEndTime(newStartTime, mins);
      if (computedEnd) draft.setField('endTime', computedEnd);
    }
  };

  const toggleSupportedLanguage = (lang: string) => {
    const list = draft.supportedLanguages || ['한국어'];
    if (list.includes(lang)) {
      if (list.length <= 1) {
        showWarning('쌤 대응 언어는 최소 1개 이상 선택해야 합니다.');
        return;
      }
      draft.setField(
        'supportedLanguages',
        list.filter((l) => l !== lang)
      );
    } else {
      draft.setField('supportedLanguages', [...list, lang]);
    }
  };

  const handleImageFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showWarning('이미지 파일(JPG, PNG, WebP)만 선택해주세요.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showWarning('이미지 파일 크기는 5MB 이하여야 합니다.');
      return;
    }

    // Made small here, so the draft kept in the browser and the file saved later are light.
    void coverPreview(file).then((result) => draft.setField('imageUrl', result)).catch(() => showWarning('이미지를 불러오지 못했습니다. 다른 이미지를 선택해주세요.'));
  };

  // Something is missing or wrong: it is said, and the page goes to that very field. The message is a layer of its own,
  // so the field is shown at once behind it and takes the cursor the moment the layer is closed.
  const fail = (target: string, message: string) => {
    showWarning(message);
    const go = (focus: boolean) => {
      const found = document.querySelector<HTMLElement>(target);
      if (!found) return;
      const card = found.closest<HTMLElement>('[data-field-card]') ?? found;
      card.scrollIntoView({ block: 'center', behavior: 'smooth' });
      card.setAttribute('data-invalid', '');
      window.setTimeout(() => card.removeAttribute('data-invalid'), 4000);
      if (focus) (found.matches('input, textarea, select, button') ? found : found.querySelector<HTMLElement>('input:not([type=hidden]):not([type=file]), textarea, select, button'))?.focus({ preventScroll: true });
    };
    go(false);
    const stop = useAlertStore.subscribe(state => { if (!state.queue.length) { stop(); window.setTimeout(() => go(true), 60); } });
  };

  const handleNext = () => {
    if (!draft.title.trim()) return fail('#lesson-title', '수업 제목을 입력해주세요');
    if (!draft.language) return fail('[data-field=language]', '수업 진행 언어를 선택해주세요');
    if (!draft.supportedLanguages || draft.supportedLanguages.length === 0) return fail('[data-field=supported]', '쌤 대응 가능 언어를 1개 이상 선택해주세요');
    if (draft.type !== '1on1' && capacityLimit !== null && (draft.capacity < 2 || draft.capacity > capacityLimit)) return fail('[data-field=capacity]', `수업 인원은 2명부터 ${capacityLimit}명까지 선택할 수 있습니다.`);
    if ((draft.schedulingMode === 'fixed' && !draft.date) || !draft.startTime || !draft.endTime) return fail(draft.schedulingMode === 'fixed' && !draft.date ? '#lesson-date' : !draft.startTime ? '#start-time' : '#end-time', '수업 날짜와 시간을 입력해주세요');
    if (draft.schedulingMode === 'fixed') {
      if (draft.date < minDate || draft.date > maxDate) return fail('#lesson-date', `수업 날짜는 오늘(${minDate})부터 3개월 이내(${maxDate}까지)로만 설정할 수 있습니다.`);
    }
    const startM = Number(draft.startTime.split(':')[1]);
    if (Number.isNaN(startM) || (startM !== 0 && startM !== 30)) return fail('#start-time', '수업 시작 시간은 30분 단위(:00 또는 :30)로 선택해주세요');
    if (!draft.price || Number(draft.price) <= 0) return fail('#lesson-price', '수강료를 입력해주세요');
    if (Number(draft.price) > 5000) return fail('#lesson-price', '수강료는 5,000달러 이하로 입력해 주세요.');
    const video = lessonVideoLink(draft.videoUrl);
    if (video === null) return fail('#lesson-video-url', '영상 주소를 확인해 주세요. https://로 시작하는 링크만 넣을 수 있어요. (예: https://youtu.be/…)');
    if (video !== draft.videoUrl) draft.setField('videoUrl', video);
    if (!categoryOptions.includes(draft.category)) return fail('[data-field=category]', '카테고리를 선택해주세요');
    const minutes = (value: string) => Number(value.split(':')[0]) * 60 + Number(value.split(':')[1]);
    const windowMinutes = minutes(draft.endTime) - minutes(draft.startTime);
    if (windowMinutes <= 0) return fail('#end-time', '종료 시간은 시작 시간 이후여야 합니다');
    if (
      draft.schedulingMode === 'fixed' &&
      (windowMinutes < 10 ||
        windowMinutes > 240 ||
        new Date(draft.date + 'T' + draft.startTime + ':00+09:00').getTime() <= Date.now())
    )
      return fail('#lesson-date', '미래의 날짜와 10~240분의 수업 시간을 선택해주세요');
    if (draft.schedulingMode === 'request') {
      const length = Number(draft.duration);
      if (!draft.weekdays.length) return fail('[data-field=weekly]', '수업 가능한 요일을 하루 이상 골라 주세요.');
      if (!Number.isFinite(length) || length < 10 || length > 240) return fail('[data-field=weekly]', '수업 시간은 10~240분으로 정해 주세요.');
      if (length > windowMinutes) return fail('#end-time', `수업 시간(${length}분)이 가능 시간대보다 길어요. 시간대를 넓혀 주세요.`);
    }

    router.push('/teacher/lessons/new/confirm');
  };

  return (
    <UiCopy><main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col bg-background px-container-margin pb-32 pt-stack-md font-body-md text-on-background">
      <div className="sticky top-16 lg:static z-40 -mx-container-margin bg-surface px-container-margin shadow-xs">
        <div className="flex h-16 items-center justify-between">
          <Link
            href="/teacher/lessons/new"
            className="text-on-surface-variant transition-opacity hover:opacity-80 active:scale-[0.98]"
            aria-label="이전 단계"
          >
            <span className="material-symbols-outlined">arrow_back</span>
          </Link>
          <h1 className="font-headline-md text-headline-md font-bold text-primary">수업 정보 입력</h1>
          <div className="w-6" />
        </div>
      </div>

      <section className="mt-stack-md flex flex-col gap-stack-sm">
        <div className="flex items-center justify-between px-1">
          <span className="font-label-lg text-label-lg text-on-surface-variant">3단계 중 2단계</span>
          <span className="font-label-lg text-label-lg text-primary">상세 정보</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 px-1" data-draft-kept="">
          <span className="text-sm text-on-surface-variant">{t('What you enter is saved automatically, so you can come back and continue.', '입력한 내용은 자동으로 저장돼요. 나갔다 와도 이어서 작성할 수 있어요.')}</span>
          <button type="button" className="min-h-11 rounded-lg px-2 text-sm font-semibold text-on-surface-variant underline underline-offset-2" onClick={() => { if (window.confirm(t('Clear everything entered and start again?', '입력한 내용을 모두 지우고 처음부터 다시 작성할까요?'))) draft.reset(); }}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">refresh</span>{t('Start over', '처음부터 다시 작성')}</button>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container-high">
          <div className="h-full w-2/3 rounded-full primary-gradient transition-all duration-500" />
        </div>
      </section>

      <form className="lesson-editor-grid mt-section-gap grid grid-cols-1 items-start gap-stack-lg lg:grid-cols-2" onSubmit={(event) => event.preventDefault()}>
        {/* 1. 수업 대표 이미지 및 소개 영상 등록 (선택 사항 - 처음에 위치) */}
        <FieldCard label="수업 대표 이미지 & 소개 영상">
          <div className="space-y-4">
            {/* 대표 이미지 등록 (선택) */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base text-primary">image</span>
                  대표 이미지 등록
                </span>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-on-surface-variant">
                  선택 사항
                </span>
              </div>

              {draft.imageUrl ? (
                <div className="relative overflow-hidden rounded-xl border border-outline-variant/30 bg-surface-container-low">
                  <div className="relative aspect-video w-full overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={draft.imageUrl}
                      alt="수업 대표 이미지 미리보기"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex items-center justify-between p-2.5 bg-surface-container-lowest border-t border-surface-container-high">
                    <span className="text-xs font-semibold text-on-surface flex items-center gap-1">
                      <span className="material-symbols-outlined text-sm text-emerald-600">check_circle</span>
                      이미지 선택됨
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="rounded-lg border border-outline-variant/30 px-2.5 py-1 text-xs font-bold text-on-surface hover:bg-surface-container-low"
                      ><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">edit</span>
                        변경
                      </button>
                      <button
                        type="button"
                        onClick={() => draft.setField('imageUrl', '')}
                        className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-50"
                      ><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">delete</span>
                        삭제
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-outline-variant/60 bg-surface-container-lowest p-6 text-center transition-all hover:border-primary/50 hover:bg-primary/5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-3xl text-primary mb-1">add_photo_alternate</span>
                  <span className="text-sm font-bold text-on-surface">클릭하여 이미지 파일 등록</span>
                  <span className="mt-1 text-xs text-on-surface-variant">
                    JPG, PNG, WebP (최대 5MB) · 미등록 시 기본 커버 적용
                  </span>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleImageFileChange}
              />
            </div>

            {/* 소개 영상 링크 (선택) */}
            <div className="border-t border-outline-variant/30 pt-3">
              <div className="mb-2 flex items-center justify-between">
                <label className="text-xs font-bold text-on-surface flex items-center gap-1.5" htmlFor="lesson-video-url">
                  <span className="material-symbols-outlined text-base text-red-500">smart_display</span>
                  수업 소개 영상 링크
                </label>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-on-surface-variant">
                  선택 사항
                </span>
              </div>
              <input
                id="lesson-video-url"
                type="url"
                placeholder="예: https://www.youtube.com/watch?v=..."
                value={draft.videoUrl}
                onChange={(e) => draft.setField('videoUrl', e.target.value)}
                className="w-full rounded-md border border-outline-variant bg-surface-container-lowest px-4 py-2.5 text-xs text-on-surface transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <p className="mt-1 text-xs text-on-surface-variant">
                YouTube 또는 영상 링크를 등록하면 수업 상세 페이지에 영상이 연결됩니다.
              </p>
            </div>
          </div>
        </FieldCard>

        {/* 2. 수업 제목 */}
        <FieldCard label="수업 제목" htmlFor="lesson-title">
          <input
            id="lesson-title"
            className="w-full rounded-md border border-outline-variant bg-surface-container-lowest px-4 py-3 font-body-md text-on-surface transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="예: 기초부터 탄탄하게! 실전 한국어 회화"
            type="text"
            value={draft.title}
            onChange={(event) => draft.setField('title', event.target.value)}
          />
        </FieldCard>

        {/* 3. 수업 진행 언어 (주 언어 - 1개 선택) */}
        <FieldCard label="수업 진행 언어 (주 언어)" field="language">
          <ChipGroup
            items={languageOptions}
            selected={draft.language || '한국어'}
            onSelect={(value) => draft.setField('language', value)}
          />
          <p className="mt-2 text-xs text-on-surface-variant">
            수업 진행 시 주로 사용할 메인 언어를 1개 선택해주세요. (현재: {draft.language || '한국어'})
          </p>
        </FieldCard>

        {/* 4. 쌤 가능 언어 · 대응 언어 (다중 선택 가능) */}
        <FieldCard label="쌤 가능 언어 · 대응 언어 (다중 선택)" field="supported">
          <div className="flex flex-wrap gap-2">
            {supportedLanguageOptions.map((lang) => {
              const isSelected = (draft.supportedLanguages || ['한국어']).includes(lang);
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => toggleSupportedLanguage(lang)}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition-all ${
                    isSelected
                      ? 'border-2 border-primary bg-primary text-white shadow-xs'
                      : 'border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-high'
                  }`}
                >
                  <span className="material-symbols-outlined text-base">
                    {isSelected ? 'check_box' : 'check_box_outline_blank'}
                  </span>
                  <span>{lang}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-on-surface-variant">
            쌤이 학생과 의사소통 및 질의응답이 가능한 언어를 모두 선택해주세요. (선택됨:{' '}
            <span className="font-semibold text-primary">{(draft.supportedLanguages || ['한국어']).map(label => translateUi(label, lang)).join(', ')}</span>)
          </p>
        </FieldCard>

        {/* 5. 수업 정원: 관리자가 정한 인원까지 고를 수 있다 */}
        {draft.type === '1on1' ? <FieldCard label="수업 정원 (인원 설정)" field="capacity"><p className="text-sm text-on-surface-variant">1:1 수업은 학생 한 명과 진행합니다.</p></FieldCard> : <FieldCard label="수업 정원 (인원 설정)" field="capacity">
          <div className="space-y-3" data-lesson-capacity-choice="">
            <div className="flex flex-wrap gap-2.5">
              {capacityLimit === null ? <p role="status" className="text-sm text-on-surface-variant">수업 정원을 불러오는 중...</p>
                : Array.from({ length: capacityLimit - 1 }, (_, index) => index + 2).map(size => (
                <button key={size} type="button" aria-pressed={draft.capacity === size} onClick={() => { draft.setField('capacity', size); draft.setField('capacityChosen', true); }}
                  className={`flex min-h-11 items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition-all ${
                    draft.capacity === size
                      ? 'border-2 border-primary bg-primary text-white shadow-xs ring-2 ring-primary/20'
                      : 'border border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary/50'
                  }`}>
                  <span className="material-symbols-outlined text-lg">group</span>
                  <span>{t(`${size} students`, `${size}명`)}</span>
                  {draft.capacity === size && <span className="material-symbols-outlined text-base">check</span>}
                </button>
              ))}
            </div>
            {capacityLimit !== null && <p className="text-xs text-on-surface-variant">
              {t(`You can open a group lesson with up to ${capacityLimit} students. The administrators set this number.`, `그룹 수업은 최대 ${capacityLimit}명까지 열 수 있습니다. 이 인원은 관리자가 정합니다.`)}
            </p>}
          </div>
        </FieldCard>}

        {/* 6. 수업 대상 (활성화 / 비활성화 전환 및 누구나 버튼) */}
        <FieldCard label="수업 대상 (권장 난이도)">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-outline-variant/30 pb-2.5">
              <div>
                <span className="text-xs font-bold text-on-surface">수업 대상 설정 여부</span>
                <p className="text-xs text-on-surface-variant">
                  {draft.hasTargetAudience
                    ? '수업 대상을 지정하여 학생 맞춤형 레벨로 개설합니다.'
                    : '수업 대상을 별도로 지정하지 않아 누구나 수강할 수 있습니다.'}
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-lg bg-surface-container-high p-1">
                <button
                  type="button"
                  id="target-audience-active-btn"
                  onClick={() => {
                    draft.setField('hasTargetAudience', true);
                    if (!draft.level) draft.setField('level', '누구나');
                  }}
                  className={`rounded-md px-3 py-1 text-xs font-bold transition-all ${
                    draft.hasTargetAudience
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                ><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">toggle_on</span>
                  활성화
                </button>
                <button
                  type="button"
                  id="target-audience-inactive-btn"
                  onClick={() => {
                    draft.setField('hasTargetAudience', false);
                    draft.setField('level', '');
                  }}
                  className={`rounded-md px-3 py-1 text-xs font-bold transition-all ${
                    !draft.hasTargetAudience
                      ? 'bg-slate-700 text-white shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                ><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">toggle_off</span>
                  비활성화
                </button>
              </div>
            </div>

            {draft.hasTargetAudience ? (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-on-surface-variant">
                    권장 대상 레벨 선택 ({draft.level || '누구나'})
                  </span>
                  <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
                    &apos;누구나&apos; 버튼 포함
                  </span>
                </div>
                <ChipGroup
                  items={levelOptions}
                  selected={lessonLevels(draft.level || '누구나')}
                  onSelect={(value) => draft.setField('level', toggleLessonLevel(draft.level, value, levelOptions))}
                />
                <p className="mt-2 text-xs font-semibold text-primary">여러 레벨을 함께 고를 수 있어요.</p>
                <p className="mt-2 text-xs text-on-surface-variant">
                  &apos;누구나&apos;를 선택하시면 특정 레벨 제한 없이 모든 학생이 자유롭게 수강할 수 있습니다.
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-xl bg-surface-container-low border border-outline-variant/30 p-3.5 text-xs text-on-surface">
                <span className="material-symbols-outlined text-lg text-on-surface-variant">public</span>
                <div>
                  <span className="font-bold text-slate-900 block">수업 대상 미지정 (비활성화 상태)</span>
                  <span className="text-on-surface-variant">
                    특정 대상을 제한하지 않으며, 누구나 참여할 수 있는 열린 수업으로 개설됩니다.
                  </span>
                </div>
              </div>
            )}
          </div>
        </FieldCard>

        {/* 7. 카테고리 */}
        <FieldCard label="카테고리" field="category">
          <ChipGroup
            items={categoryOptions}
            selected={draft.category}
            onSelect={(value) => draft.setField('category', value)}
          />
          <p className="mt-2 text-xs text-on-surface-variant">학생에게 표시할 수업 카테고리를 선택해주세요.</p>
        </FieldCard>

        {/* 8. 수업 개설 방식 */}
        <FieldCard label="수업 개설 방식">
          <div className="flex gap-3">
            {(['fixed', 'request'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={draft.schedulingMode === mode}
                onClick={() => draft.setField('schedulingMode', mode)}
                className={
                  draft.schedulingMode === mode
                    ? 'rounded-lg border p-3 bg-primary text-white font-semibold'
                    : 'rounded-lg border p-3 hover:bg-surface-container-low'
                }
              >
                {mode === 'fixed' ? '시간 확정형' : '학생 신청형'}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm text-on-surface-variant">
            {draft.schedulingMode === 'fixed'
              ? '정해진 날짜와 시간에 수업을 개설합니다. 시작 시간을 지정하고 50분/70분 수업을 선택하면 종료 시간이 자동 계산됩니다.'
              : '매주 가능한 시간 중 학생이 선택하면 일정이 생성됩니다. 예약은 결제 완료 후 확정됩니다.'}
          </p>
        </FieldCard>

        {draft.schedulingMode === 'request' && (
          <FieldCard label="매주 가능한 요일 및 회당 수업 시간" field="weekly">
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: 7 }, (_, index) => (
                <button
                  type="button"
                  key={index}
                  aria-pressed={draft.weekdays.includes(index)}
                  className={
                    draft.weekdays.includes(index)
                      ? 'rounded-lg border p-3 bg-primary text-white font-semibold'
                      : 'rounded-lg border p-3 hover:bg-surface-container-low'
                  }
                  onClick={() =>
                    draft.setField(
                      'weekdays',
                      draft.weekdays.includes(index)
                        ? draft.weekdays.filter((value) => value !== index)
                        : [...draft.weekdays, index]
                    )
                  }
                >
                  {weekdayLabel(index, lang)}
                </button>
              ))}
            </div>
            <input
              type="number"
              placeholder="회당 수업 시간(분) (10~240)"
              value={draft.duration}
              min={10}
              max={240}
              onChange={(event) => draft.setField('duration', event.target.value)}
              className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container-lowest p-3"
            />
          </FieldCard>
        )}

        {/* 9. 수업 날짜 및 시간 (한국 시간) */}
        <FieldCard
          className="lesson-schedule-card lg:col-span-2"
          label={
            draft.schedulingMode === 'fixed'
              ? '수업 날짜 및 시간 (한국 시간)'
              : '신청 가능한 시간대 (한국 시간)'
          }
        >
          <div className="space-y-4">
            <div hidden={draft.schedulingMode === 'request'}>
              <div className="mb-2 flex items-center justify-between">
                <label className="block font-label-sm text-label-sm text-on-surface-variant" htmlFor="lesson-date">
                  수업 날짜
                </label>
                <span className="text-xs text-primary font-semibold">현재일 기준 최대 3개월까지 선택 가능</span>
              </div>
              <input
                disabled={draft.schedulingMode === 'request'}
                id="lesson-date"
                type="date"
                min={minDate}
                max={maxDate}
                className="w-full rounded-md border border-outline-variant bg-surface-container-lowest px-4 py-3 font-body-md text-on-surface transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary"
                value={draft.date}
                onChange={(event) => draft.setField('date', event.target.value)}
              />
              <p className="mt-1.5 text-xs text-on-surface-variant">
                수업 날짜는 오늘({minDate})부터{' '}
                <span className="font-semibold text-primary">최대 3개월({maxDate})</span>까지 설정할 수 있습니다.
              </p>
            </div>

            {/* 시작 시간 입력: 스크롤로 30분 단위 바로 선택 */}
            <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <label className="block font-label-sm text-label-sm font-bold text-on-surface" htmlFor="start-time">
                    수업 시작 시간 <span className="text-primary text-xs font-semibold">(30분 단위 스크롤 선택)</span>
                  </label>
                  <p className="text-xs text-on-surface-variant">
                    00분 및 30분 단위 슬롯을 스크롤하여 바로 선택하실 수 있습니다.
                  </p>
                </div>
                {draft.startTime && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
                    <span className="material-symbols-outlined text-[13px]">schedule</span>
                    {draft.startTime} 선택됨
                  </span>
                )}
              </div>

              {/* 1. 드롭다운 스크롤 선택 (모바일 네이티브 스크롤 휠 & 데스크톱 드롭다운) */}
              <div className="relative">
                <select
                  id="start-time"
                  value={draft.startTime}
                  onChange={(e) => handleStartTimeChange(e.target.value)}
                  className="w-full appearance-none rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-3 font-body-md text-on-surface transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary pr-9"
                >
                  <option value="">수업 시작 시간 선택 (30분 단위)</option>
                  <optgroup label="오전 슬롯 (00:00 ~ 11:30)">
                    {TIME_SLOTS_30MIN.filter((s) => s.period === '오전').map((slot) => (
                      <option key={slot.value} value={slot.value}>
                        {t(`${slot.displayTime} ${slot.period === '오전' ? 'AM' : 'PM'} (${slot.value})`, `${slot.period} ${slot.displayTime} (${slot.value})`)}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="오후 슬롯 (12:00 ~ 23:30)">
                    {TIME_SLOTS_30MIN.filter((s) => s.period === '오후').map((slot) => (
                      <option key={slot.value} value={slot.value}>
                        {t(`${slot.displayTime} ${slot.period === '오전' ? 'AM' : 'PM'} (${slot.value})`, `${slot.period} ${slot.displayTime} (${slot.value})`)}
                      </option>
                    ))}
                  </optgroup>
                </select>
                <span className="material-symbols-outlined pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-lg">
                  unfold_more
                </span>
              </div>

              {/* 2. 스크롤 박스로 바로 클릭하여 선택 (빠른 스크롤 슬롯 컨테이너) */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-2.5">
                <div className="mb-1.5 flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-on-surface-variant flex items-center gap-1">
                    <span className="material-symbols-outlined text-xs text-primary">swap_vert</span>
                    전체 시간 스크롤 목록에서 바로 선택
                  </span>
                  <span className="text-xs text-outline">48개 슬롯 (00:00 ~ 23:30)</span>
                </div>
                <div
                  id="time-slot-scroll-container"
                  ref={timeSlotsRef}
                  className="grid max-h-40 grid-cols-3 sm:grid-cols-4 gap-1.5 overflow-y-auto p-1 scrollbar-thin"
                >
                  {TIME_SLOTS_30MIN.map((slot) => {
                    const isSelected = draft.startTime === slot.value;
                    return (
                      <button
                        key={slot.value}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleStartTimeChange(slot.value)}
                        className={`flex flex-col items-center justify-center rounded-lg py-2 px-1 text-center transition-all ${
                          isSelected
                            ? 'primary-gradient text-white shadow-xs font-bold scale-[1.02]'
                            : 'border border-outline-variant/30 bg-surface-container-lowest text-on-surface hover:border-primary/50 hover:bg-primary/5'
                        }`}
                      >
                        <span className="text-xs font-bold">{slot.value}</span>
                        <span className={`text-xs ${isSelected ? 'text-white/80' : 'text-outline'}`}>
                          {t(slot.period === '오전' ? 'AM' : 'PM', slot.period)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 수업 시간 길이 선택: 50분 수업, 70분 수업 (시작 시간부터 자동 계산) */}
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-label-sm text-xs font-bold text-primary">
                  수업 시간 선택 (시작 시간부터 자동 계산)
                </span>
                {draft.duration && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                    <span className="material-symbols-outlined text-[13px]">check_circle</span>
                    {draft.duration}분 선택됨
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5">
                {durationOptions.map((opt) => {
                  const isSel = String(opt.minutes) === String(draft.duration);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleDurationSelect(opt.minutes)}
                      className={`flex flex-1 min-w-[120px] items-center justify-center gap-2 rounded-xl py-3 px-3 text-sm font-bold transition-all ${
                        isSel
                          ? 'primary-gradient text-white shadow-xs scale-[1.02]'
                          : 'border border-outline-variant/60 bg-surface-container-lowest text-on-surface hover:border-primary/50'
                      }`}
                    >
                      <span className="material-symbols-outlined text-lg">timer</span>
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-on-surface-variant">
                {draft.startTime
                  ? `시작 시간(${draft.startTime}) 기준으로 종료 시간이 ${draft.endTime || '계산 중'}으로 자동 설정됩니다.`
                  : '시작 시간(30분 단위)을 먼저 선택하시면 종료 시간이 자동으로 설정됩니다.'}
              </p>
            </div>

            {/* 종료 시간 확인 / 미세 조정 */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="block font-label-sm text-label-sm text-on-surface-variant" htmlFor="end-time">
                  수업 종료 시간
                </label>
              </div>
              <input
                id="end-time"
                type="time"
                className="w-full rounded-md border border-outline-variant bg-surface-container-lowest px-4 py-3 font-body-md text-on-surface transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary"
                value={draft.endTime}
                onChange={(event) => draft.setField('endTime', event.target.value)}
              />
            </div>
          </div>
        </FieldCard>

        {/* 10. 수강료 */}
        <FieldCard label="회당 수강료 (USD)" htmlFor="lesson-price">
          <div className="relative">
            <input
              id="lesson-price"
              className="w-full rounded-md border border-outline-variant bg-surface-container-lowest py-3 pl-9 pr-16 font-body-md text-on-surface transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="0"
              type="number"
              inputMode="decimal"
              min="0.5"
              max="5000"
              step="0.5"
              value={draft.price}
              onChange={(event) => draft.setField('price', event.target.value)}
            />
            <span aria-hidden className="absolute left-4 top-1/2 -translate-y-1/2 font-body-md text-on-surface-variant">$</span>
            <span className="absolute right-4 top-1/2 -translate-y-1/2 font-body-md text-on-surface-variant">USD</span>
          </div>
          <PriceNote usd={draft.price} />
        </FieldCard>

        {/* 11. 상세 설명 */}
        <FieldCard label="수업 상세 설명" htmlFor="lesson-description">
          <textarea
            id="lesson-description"
            className="w-full resize-none rounded-md border border-outline-variant bg-surface-container-lowest px-4 py-3 font-body-md text-on-surface transition-all focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="수강 대상, 커리큘럼, 수업 방식 등을 자세히 적어주세요."
            rows={5}
            value={draft.description}
            onChange={(event) => draft.setField('description', event.target.value)}
          />
        </FieldCard>
      </form>

      <div className="mt-8 mb-8 flex justify-end">
        <button
          type="button"
          onClick={handleNext}
          className="block w-full lg:w-auto lg:min-w-64 lg:px-8 rounded-xl primary-gradient-btn py-4 text-center font-label-lg text-label-lg text-white shadow-xs transition-opacity hover:opacity-90 active:scale-[0.98]"
        >
          다음 단계로 (수업 개설 확인)<span translate="no" aria-hidden="true" className="material-symbols-outlined ml-1.5 align-[-5px] text-[20px]">arrow_forward</span>
        </button>
      </div>
    </main></UiCopy>
  );
}

function FieldCard({ label, htmlFor, children, className = '', field }: { label: string; htmlFor?: string; children: ReactNode; className?: string; /** A name the check before "next" finds this card by. */ field?: string }) {
  return (
    <UiCopy><section data-field-card="" data-field={field} className={`min-w-0 scroll-mt-24 rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-stack-md shadow-xs transition-shadow data-[invalid]:border-error data-[invalid]:ring-4 data-[invalid]:ring-error/25 ${className}`}>
      <label className="mb-stack-sm block font-label-lg text-label-lg text-on-surface font-semibold" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
    </section></UiCopy>
  );
}

function ChipGroup({ items, selected, onSelect }: { items: string[]; /** One choice, or several when more than one can be chosen at once. */ selected: string | string[]; onSelect: (value: string) => void }) {
  return (
    <UiCopy><div className="flex flex-wrap gap-2">
      {items.map((item) => {
        const active = Array.isArray(selected) ? selected.includes(item) : selected === item;
        return (
          <button
            key={item}
            type="button"
            onClick={() => onSelect(item)}
            aria-pressed={active}
            className={`rounded-lg px-4 py-2 font-label-sm text-label-sm transition-colors ${
              active
                ? 'border-2 border-primary bg-primary text-white font-bold shadow-xs'
                : 'border border-outline-variant text-on-surface-variant hover:bg-surface-container-high'
            }`}
          >
            {item}
          </button>
        );
      })}
    </div></UiCopy>
  );
}
