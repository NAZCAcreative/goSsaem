'use client';
import { Price, priceBucketLabel, useUsdRate } from '@/lib/money';
import { FitChips } from '@/components/features/FitChips';
import { IntroVideoButton } from '@/components/features/teacher/IntroVideoButton';
import { TeacherBadges } from '@/components/features/teacher/TeacherBadges';
import { DEFAULT_TIME_ZONE, formatLessonTime } from '@/lib/time';
import { translateUi } from '@/lib/i18n/messages';
import { useUiLanguage } from '@/lib/i18n/language';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { PageLoading } from '@/components/shared/PageLoading';
import Link from 'next/link';
import { TeacherImage } from '@/components/shared/LearningImage';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import {
  searchTeachers,
  addWishlist,
  removeWishlist,
  listWishlistedTeacherIds,
  type TeacherCard as TeacherCardData,
  type AvailabilityPeriod,
} from '@/lib/queries/teachers';
import { useAuthStore } from '@/stores/auth-store';
import { showToast } from '@/components/shared/Toast';
import { TeacherSearchForm } from '@/components/shared/TeacherSearchForm';
import { DiscoverySwitcher } from '@/components/shared/DiscoveryGateway';
import experience from '@/components/shared/StudentExperience.module.css';

const PAGE_SIZE = 8;
const FILTERS = ['TOPIK 전문', '비즈니스', 'K-POP 한국어', '여행 회화', '회화'];

const SORT_OPTIONS: { value: 'recommended' | 'rating' | 'price' | 'popular'; label: string }[] = [
  { value: 'recommended', label: '추천순' },
  { value: 'rating', label: '평점순' },
  { value: 'price', label: '가격 낮은순' },
  { value: 'popular', label: '인기순' },
];

const PRICE_BUCKETS: { value: 'all' | 'low' | 'mid' | 'high'; label: string }[] = [
  { value: 'all', label: '전체 가격' },
  // Named in dollars where they are shown, at the rate in use.
  { value: 'low', label: '' },
  { value: 'mid', label: '' },
  { value: 'high', label: '' },
];

const PERIOD_OPTIONS: { value: AvailabilityPeriod; label: string }[] = [
  { value: 'morning', label: '오전' },
  { value: 'afternoon', label: '오후' },
  { value: 'evening', label: '저녁' },
];

function TeacherCard({
  teacher,
  favorite,
  onToggleFavorite,
  recentBookings,
}: {
  teacher: TeacherCardData;
  favorite: boolean;
  onToggleFavorite: () => void;
  recentBookings: number;
}) {
  const { lang } = useUiLanguage();
  // A teacher with several lessons: each is listed with its own price and its own way to book it.
  const lessons = teacher.lessons ?? [], [allLessons, setAllLessons] = useState(false);
  const shownLessons = allLessons ? lessons : lessons.slice(0, 3);
  const when = (iso: string) => new Intl.DateTimeFormat(lang, { timeZone: DEFAULT_TIME_ZONE, month: 'short', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  // With a free trial among them the lowest price would read as "₩0": the price shown is the lowest one that is paid.
  const paid = lessons.filter(lesson => lesson.price > 0).map(lesson => lesson.price);
  const fromPrice = paid.length ? Math.min(...paid) : teacher.minPrice;
  return (
    <UiCopy><article className="group relative overflow-hidden rounded-2xl border border-[#e8dfef] bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:border-[#c8b1df] hover:shadow-lg">
      <Link href={`/teachers/${teacher.id}`} aria-label={`${teacher.name} 쌤 상세 소개 보기`} className="absolute inset-0 z-10 rounded-xl focus-visible:outline-offset-[-3px]" />
      <div className="flex gap-4">
        <div className="relative flex-shrink-0">
          <TeacherImage name={teacher.name} avatarUrl={teacher.avatarUrl} avatarIsGenerated={teacher.avatarIsGenerated} specialties={teacher.specialties} className="h-36 w-28 rounded-lg sm:h-48 sm:w-40" />
        </div>

        <div className="min-w-0 flex-grow">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="flex flex-wrap items-center gap-1 font-headline-md text-headline-md text-on-surface">
                {teacher.name}쌤
                {teacher.isVerified && (
                  <span role="img" aria-label="고쌤 승인 쌤" title="고쌤 승인 쌤" className="material-symbols-outlined text-[18px] text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>
                    verified
                  </span>
                )}
              </h3>
              <TeacherBadges badges={teacher.badges} className="my-1.5" />
              <div className="mb-2 flex flex-wrap items-center gap-1 text-on-surface-variant">
                <span className="material-symbols-outlined text-[16px] text-[#FFD700]" style={{ fontVariationSettings: "'FILL' 1" }}>
                  star
                </span>
                <span className="font-label-lg text-label-lg">{teacher.ratingCount ? teacher.ratingAvg.toFixed(1) : '신규 쌤'}</span>
                <span className="font-body-md text-body-md opacity-70">{teacher.ratingCount>0 ? '후기 '+teacher.ratingCount+'개' : ''}</span>
              </div>
              <IntroVideoButton url={teacher.introVideoUrl} name={teacher.name} className="mb-2" />
              {/* What speaks for the teacher. When each lesson meets is in the list of lessons below. */}
              {!!teacher.yearsExperience && teacher.yearsExperience > 0 && <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-on-surface" data-teacher-years=""><span className="material-symbols-outlined text-[14px] text-primary" aria-hidden="true">school</span><span>강의 경력</span> {teacher.yearsExperience}<span>년</span></p>}
              {!!teacher.interests?.length && <p className="mb-2 break-words text-xs text-secondary">함께 이야기해요 · {teacher.interests.map(interest => translateUi(interest, lang)).join(' · ')}</p>}
              {recentBookings > 0 && (
                <p className="mb-2 flex items-center gap-1 font-label-sm text-label-sm font-semibold text-secondary">
                  <span className="material-symbols-outlined text-[14px]">local_fire_department</span>
                  최근 30일 {recentBookings}회 예약
                </p>
              )}
            </div>
            <button
              type="button"
              className="relative z-20 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-secondary/5 hover:text-secondary active:scale-[0.98]"
              aria-label={`${teacher.name} 찜하기`}
              onClick={onToggleFavorite}
            >
              <span className="material-symbols-outlined" style={favorite ? { fontVariationSettings: "'FILL' 1" } : undefined}>
                favorite
              </span>
            </button>
          </div>

          <FitChips fit={teacher.fit} className="mb-2" />
          {teacher.headline && <p translate="no" className="mb-2 font-body-md text-body-md font-semibold text-on-surface">{teacher.headline}</p>}
          {teacher.bio && <p translate="no" className="mb-2 line-clamp-3 break-words text-sm leading-relaxed text-on-surface-variant" data-teacher-bio="">{teacher.bio}</p>}

          <div className="mb-3 flex flex-wrap gap-1.5">
            {teacher.specialties.map((label, index) => (
              <span
                key={label}
                className={`rounded px-2 py-0.5 text-xs font-semibold ${
                  index === 0 ? 'bg-primary/10 text-primary' : index === 1 ? 'bg-secondary/10 text-secondary' : 'bg-tertiary/10 text-tertiary'
                }`}
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {lessons.length > 0 && <section className="relative z-20 mt-4 border-t border-surface-container pt-4" aria-label="열린 수업" data-teacher-lessons="">
        <h4 className="mb-2 flex items-center gap-2 text-sm font-bold text-on-surface">열린 수업<span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">{lessons.length}</span>{lessons.length > 1 && <span className="ml-auto text-xs font-medium text-on-surface-variant">수업을 누르면 자세한 내용을 볼 수 있어요</span>}</h4>
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
          {shownLessons.map(lesson => <li key={lesson.id}>
            <Link href={`/lessons/${lesson.id}${lesson.nextStart ? `?start=${encodeURIComponent(lesson.nextStart)}` : ''}`} data-teacher-lesson={lesson.id}
              className="flex min-h-12 min-w-0 items-center gap-2 rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-3 py-2 transition-colors hover:border-primary hover:bg-primary/5 active:scale-[0.99]">
              <span className="shrink-0 rounded-md bg-secondary/10 px-2 py-1 text-xs font-bold text-secondary">{lesson.type === '1on1' ? '1:1' : lesson.type === 'free_trial' ? '무료 체험' : '그룹'}</span>
              <span className="min-w-0 flex-1">
                <span translate="no" className="line-clamp-2 break-words text-sm font-semibold leading-snug text-on-surface">{lesson.title}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-on-surface-variant">
                  <span className="flex items-center gap-1 font-semibold text-on-surface" data-teacher-lesson-time=""><span className="material-symbols-outlined text-[14px]" aria-hidden="true">schedule</span>
                    {lesson.nextStart ? <time dateTime={lesson.nextStart}>{when(lesson.nextStart)}</time> : '예약 화면에서 시간 선택'}</span>
                  {lesson.type !== '1on1' && <span className="flex items-center gap-1" title="정원"><span className="material-symbols-outlined text-[14px]" aria-hidden="true">group</span><span className="sr-only">정원</span>
                    {lesson.nextStart && lesson.remaining != null ? <>{Math.max(0, lesson.capacity - lesson.remaining)}/{lesson.capacity}</> : lesson.capacity}</span>}
                </span>
              </span>
              <span className="shrink-0 text-sm font-bold text-primary"><Price krw={lesson.price} free="무료" /></span>
              <span className="material-symbols-outlined hidden shrink-0 text-[20px] text-on-surface-variant min-[400px]:block" aria-hidden="true">chevron_right</span>
            </Link>
          </li>)}
        </ul>
        {lessons.length > 3 && <button type="button" onClick={() => setAllLessons(value => !value)} aria-expanded={allLessons} data-teacher-lessons-more=""
          className="mt-2 flex min-h-11 w-full items-center justify-center gap-1 rounded-lg text-sm font-semibold text-primary hover:bg-primary/5">
          {allLessons ? '접기' : <><span>수업 더 보기</span> <span>+{lessons.length - 3}</span></>}
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{allLessons ? 'expand_less' : 'expand_more'}</span>
        </button>}
      </section>}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-surface-container pt-4">
        <p className="font-headline-md text-headline-md font-bold text-primary">
          {fromPrice == null ? '가격 문의' : fromPrice > 0 ? <Price krw={fromPrice} /> : '무료'}
          <span className="text-xs font-normal text-on-surface-variant">{fromPrice != null && fromPrice > 0 ? '부터 · 1인·1회' : ''}</span>
        </p>
        <div className="relative z-20 flex min-w-0 flex-1 basis-56 gap-2">
          <Link
            href={`/teachers/${teacher.id}`}
            className="flex min-h-11 flex-1 items-center justify-center rounded-lg border border-primary px-3 py-2 text-center font-label-lg text-primary transition-colors hover:bg-primary/5 active:scale-[0.98]"
          >
            프로필 보기
          </Link>
          {/* One lesson: its page (what it is, when it meets) comes before booking. Several: the list above is where one is chosen. */}
          {lessons.length === 1 && <Link
            href={`/lessons/${lessons[0].id}`} data-teacher-lesson-info=""
            className="flex min-h-11 flex-1 items-center justify-center rounded-lg bg-gradient-to-r from-primary to-secondary px-3 py-2 text-center font-label-lg text-white shadow-md transition-transform active:scale-[0.98]"
          >
            수업 정보 보기
          </Link>}
        </div>
      </div>
    </article></UiCopy>
  );
}

function SearchContent() {
  const { t } = useUiLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const user = useAuthStore((s) => s.user);
  const [activeFilter, setActiveFilter] = useState<string | null>(null);
  const [teachers, setTeachers] = useState<TeacherCardData[]>([]);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [recentBookingMap, setRecentBookingMap] = useState<Map<string, number>>(new Map());
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<(typeof SORT_OPTIONS)[number]['value']>('recommended');
  const [priceBucket, setPriceBucket] = useState<(typeof PRICE_BUCKETS)[number]['value']>('all');
  const usdRate = useUsdRate();
  const [selectedPeriods, setSelectedPeriods] = useState<Set<AvailabilityPeriod>>(new Set());
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [popularityAvailable, setPopularityAvailable] = useState(true);

  const query = (searchParams.get('q') ?? '').trim();

  const filterKey = JSON.stringify([query, activeFilter, priceBucket, [...selectedPeriods].sort(), sortBy]);
  const [loadedKey, setLoadedKey] = useState('');
  const effectivePage = filterKey === loadedKey ? page : 1;
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setLoadError(false);
    const timer = setTimeout(() => {
      searchTeachers({ query, specialty: activeFilter, price: priceBucket, periods: [...selectedPeriods], sort: sortBy, page: effectivePage, size: PAGE_SIZE }).then(result => {
        if (cancelled) return;
        setTeachers(result.items); setTotal(result.total);
        setPopularityAvailable(result.popularityAvailable !== false);
        setRecentBookingMap(new Map(result.items.map(item => [item.id, item.recentBookings])));
        setLoadedKey(filterKey); setPage(effectivePage);
      }).catch(() => { if (!cancelled) { setLoadError(true); setTeachers([]); setTotal(0); } })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 200);
    return () => { cancelled = true; clearTimeout(timer); };
  // filterKey contains all search inputs; stale responses are ignored.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey, effectivePage, retry]);

  useEffect(() => {
    let cancelled = false;
    setFavorites(new Set());
    if (user) void listWishlistedTeacherIds(user.id).then(ids => {
      if (!cancelled) setFavorites(ids);
    }).catch(() => { if (!cancelled) showToast('찜 목록을 불러오지 못했습니다.'); });
    return () => { cancelled = true; };
  }, [user]);
  const visibleTeachers = loading ? [] : teachers;

  const activeFilterCount = (priceBucket !== 'all' ? 1 : 0) + selectedPeriods.size + (sortBy !== 'recommended' ? 1 : 0);

  const togglePeriod = (period: AvailabilityPeriod) => {
    setSelectedPeriods((prev) => {
      const next = new Set(prev);
      if (next.has(period)) next.delete(period);
      else next.add(period);
      return next;
    });
  };

  const toggleFavorite = async (teacherId: string) => {
    if (!user) {
      showToast('로그인 후 찜할 수 있습니다');
      return;
    }
    const isFavorite = favorites.has(teacherId);
    setFavorites((current) => {
      const next = new Set(current);
      if (isFavorite) next.delete(teacherId);
      else next.add(teacherId);
      return next;
    });

    try {
      if (isFavorite) await removeWishlist(user.id, teacherId);
      else await addWishlist(user.id, teacherId);
    } catch {
      showToast('찜하기 처리에 실패했습니다');
      setFavorites((current) => {
        const next = new Set(current);
        if (isFavorite) next.add(teacherId);
        else next.delete(teacherId);
        return next;
      });
    }
  };

  return (
    <UiCopy><div className={`${experience.experience} teacher-recommend-page min-h-screen bg-background pb-32 font-body-md text-on-background`}>
      <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-container-margin pt-stack-md">
        <button
          type="button"
          className="flex h-11 w-11 items-center justify-center rounded-lg transition-colors hover:bg-surface-container"
          aria-label="뒤로가기"
          onClick={() => router.back()}
        >
          <span className="material-symbols-outlined text-on-surface">arrow_back</span>
        </button>
        <h1 className="font-headline-lg-mobile text-headline-lg-mobile font-bold text-primary">쌤 검색</h1>
      </div>

      <main className="mx-auto w-full max-w-7xl px-container-margin pb-6">
        <DiscoverySwitcher active="teachers" query={query}/>
        <section className="mb-section-gap pt-4">
          <div className="mb-6 space-y-4 rounded-3xl border border-outline-variant bg-gradient-to-br from-primary-container/70 to-surface-bright p-6 sm:p-8">
            <p className="text-xs font-bold tracking-[.15em] text-primary">MEET YOUR NEXT CONNECTION</p>
            <h2 className="text-2xl font-bold leading-snug tracking-tight text-on-surface sm:text-3xl">좋은 대화는,<br/>잘 맞는 쌤부터.</h2>
            <TeacherSearchForm query={query} destination="/student/teachers" />
            <p className="text-body-md text-on-surface-variant">쌤 이름, 소개, 전문 분야와 공개된 수업명으로 검색해 보세요.</p>
          </div>

          <div className="scrollbar-hide flex gap-2 overflow-x-auto pb-2">
            <button
              type="button"
              onClick={() => setActiveFilter(null)}
              className={`flex items-center gap-1 min-h-11 shrink-0 whitespace-nowrap rounded-lg px-4 py-2 font-label-lg transition-colors ${
                activeFilter === null ? 'bg-primary text-on-primary shadow-md' : 'border border-outline-variant/30 bg-surface-container-highest text-on-surface-variant'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">tune</span>
              전체
            </button>
            {FILTERS.map((filter) => {
              const active = activeFilter === filter;
              return (
                <button
                  key={filter}
                  type="button"
                  className={`min-h-11 shrink-0 whitespace-nowrap rounded-lg border px-4 py-2 font-label-lg transition-colors ${
                    active ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant/30 bg-surface-container-highest text-on-surface-variant'
                  }`}
                  onClick={() => setActiveFilter(active ? null : filter)}
                >
                  {filter}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              aria-pressed={filtersOpen}
              className={`flex shrink-0 items-center gap-1 min-h-11 shrink-0 whitespace-nowrap rounded-lg border px-4 py-2 font-label-lg transition-colors ${
                filtersOpen || activeFilterCount > 0 ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant/30 bg-surface-container-highest text-on-surface-variant'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">filter_list</span>
              필터·정렬
              {activeFilterCount > 0 && <span className="rounded-full bg-white/25 px-1.5 text-xs font-bold">{activeFilterCount}</span>}
            </button>
          </div>

          {filtersOpen && (
            <div className="mt-4 space-y-4 rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-4">
              <div>
                <p className="mb-2 font-label-sm text-label-sm font-semibold text-on-surface-variant">정렬</p>
                <div className="flex flex-wrap gap-2">
                  {SORT_OPTIONS.filter(option => option.value !== 'popular' || popularityAvailable).map((option) => {
                    const active = sortBy === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setSortBy(option.value)}
                        className={`min-h-11 rounded-lg border px-3 py-1.5 font-label-sm text-label-sm transition-colors ${
                          active ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant/30 bg-surface-container-highest text-on-surface-variant'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 font-label-sm text-label-sm font-semibold text-on-surface-variant">가격 (50분 기준)</p>
                <div className="flex flex-wrap gap-2">
                  {PRICE_BUCKETS.map((option) => {
                    const active = priceBucket === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setPriceBucket(option.value)}
                        className={`min-h-11 rounded-lg border px-3 py-1.5 font-label-sm text-label-sm transition-colors ${
                          active ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant/30 bg-surface-container-highest text-on-surface-variant'
                        }`}
                      >
                        {option.label || priceBucketLabel(option.value, usdRate)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 font-label-sm text-label-sm font-semibold text-on-surface-variant">가능한 시간대</p>
                <div className="flex flex-wrap gap-2">
                  {PERIOD_OPTIONS.map((option) => {
                    const active = selectedPeriods.has(option.value);
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => togglePeriod(option.value)}
                        className={`min-h-11 rounded-lg border px-3 py-1.5 font-label-sm text-label-sm transition-colors ${
                          active ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant/30 bg-surface-container-highest text-on-surface-variant'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSortBy('recommended');
                    setPriceBucket('all');
                    setSelectedPeriods(new Set());
                  }}
                  className="font-label-sm text-label-sm text-primary hover:underline"
                >
                  필터 초기화
                </button>
              )}
            </div>
          )}
        </section>

        <section className={experience.teacherResults} aria-label="쌤 검색 결과">
          <p role="status" translate="no" className="font-label-sm text-label-sm text-on-surface-variant">
            {loading ? '' : t(
              `${query ? `Results for “${query}”` : 'All teachers'} · ${total} ${total === 1 ? 'teacher' : 'teachers'}`,
              `${query ? `“${query}” 검색 결과` : '전체 쌤'} · ${total}명`,
            )}
          </p>
          {loading && <p className="py-16 text-center font-body-md text-on-surface-variant">쌤을 찾고 있어요...</p>}
          {loadError && <div role="alert" className="rounded-xl bg-error-container/20 p-4 text-error">검색을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.<button onClick={() => setRetry(value => value + 1)} className="ml-3 min-h-11 font-semibold">다시 시도</button></div>}
          {!loading && !loadError && visibleTeachers.length === 0 && (
            <div className="flex flex-col items-center gap-3 py-16 text-center">
              <p className="font-body-md text-on-surface-variant">조건에 맞는 쌤이 없어요. 검색어를 바꾸거나 필터를 해제해 보세요.</p>
              <button
                type="button"
                onClick={() => {
                  router.push('/student/teachers');
                  setActiveFilter(null);
                  setSortBy('recommended');
                  setPriceBucket('all');
                  setSelectedPeriods(new Set());
                }}
                className="rounded-lg bg-primary px-5 py-2.5 font-label-lg text-label-lg text-on-primary shadow-md transition-opacity hover:opacity-90"
              >
                필터 초기화하고 전체 쌤 보기
              </button>
            </div>
          )}
          {visibleTeachers.map((teacher) => (
            <TeacherCard
              key={teacher.id}
              teacher={teacher}
              favorite={favorites.has(teacher.id)}
              onToggleFavorite={() => toggleFavorite(teacher.id)}
              recentBookings={recentBookingMap.get(teacher.id) ?? 0}
            />
          ))}

          {!loading && visibleTeachers.length > 0 && (
            <div className="flex flex-col items-center gap-3 py-5">
              <p role="status" className="text-sm text-on-surface-variant">
                전체 {total}명 · {page}페이지
              </p>
              {(page > 1 || page * PAGE_SIZE < total) && (
                <button
                  type="button"
                  onClick={() => setPage((count) => count * PAGE_SIZE < total ? count + 1 : 1)}
                  className="flex min-h-12 w-full max-w-sm items-center justify-center gap-2 rounded-xl border border-primary/30 bg-white px-6 py-3 font-label-lg font-bold text-primary transition-colors hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {page * PAGE_SIZE < total ? '다음 페이지' : '처음으로'}
                  <span className="text-sm font-normal">{page * PAGE_SIZE < total ? `${Math.min(PAGE_SIZE, total - page * PAGE_SIZE)}명` : '1페이지'}</span>
                  <span aria-hidden="true" className="material-symbols-outlined text-[20px]">expand_more</span>
                </button>
              )}
            </div>
          )}

          <Link href="/guide" className="block rounded-xl bg-primary/5 p-6 text-primary">처음이신가요? 예약과 수업 이용 방법 확인하기 →</Link>
        </section>
      </main>
    </div></UiCopy>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <SearchContent />
    </Suspense>
  );
}
