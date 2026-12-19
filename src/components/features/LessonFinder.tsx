'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, Gift, Shapes, Sparkles, User, Users } from 'lucide-react';
import { useUiLanguage } from '@/lib/i18n/language';
import { getLessonCatalog, readCatalogFilters } from '@/lib/queries/lessonCatalog';
import { byPopularity } from '@/lib/lessonOptions';
import { useOneOnOneOpen } from '@/lib/oneOnOne';

export type FinderChoice = { type: string; level: string; category: string };
const ANY = '';
const LEVEL_ORDER = ['입문', '초급', '중급', '고급', 'TOPIK I', 'TOPIK II'];
const rank = (level: string) => level === '누구나' ? 99 : LEVEL_ORDER.indexOf(level) < 0 ? 50 : LEVEL_ORDER.indexOf(level);

/**
 * Finding a lesson one question at a time, the way a teacher opens one: how to learn, at which level, about what.
 * Each answer goes on to the next question; the last one shows the lessons. Every question can be left open
 * ("any"), and the whole thing can be skipped for the full list.
 */
export function LessonFinder({ onDone, onSkip }: { /** The three answers: the lessons are shown for them. */ onDone: (choice: FinderChoice) => void; /** Straight to every lesson, with the usual filters. */ onSkip: () => void }) {
  const { t } = useUiLanguage();
  const oneOnOne = useOneOnOneOpen();
  const [step, setStep] = useState(0), [choice, setChoice] = useState<{ type?: string; level?: string; category?: string }>({});
  // The levels and topics lessons are open for right now, whatever their kind.
  const [open, setOpen] = useState<{ levels: string[]; categories: string[] } | null>(null);
  useEffect(() => {
    let live = true;
    getLessonCatalog({ ...readCatalogFilters(new URLSearchParams()), type: 'all' }).then(data => { if (live) setOpen({ levels: data.levels ?? [], categories: data.categories ?? [] }); }).catch(() => { if (live) setOpen({ levels: [], categories: [] }); });
    return () => { live = false; };
  }, []);
  const heading = useRef<HTMLHeadingElement>(null), moved = useRef(false);
  useEffect(() => { if (moved.current) heading.current?.focus(); }, [step]);
  const steps = [
    { key: 'type' as const, title: t('How would you like to learn?', '어떻게 배우고 싶나요?'), hint: t('You can change this later.', '나중에 바꿀 수 있어요.'), any: t('Either is fine', '상관없어요'),
      options: [
        { value: 'group', label: t('Group lesson', '그룹수업'), note: t('Learn together with others who share your interest', '같은 관심사인 사람들과 함께'), icon: <Users size={22} aria-hidden /> },
        ...(oneOnOne ? [{ value: '1on1', label: t('One-to-one', '1:1 수업'), note: t('Fitted to your own goal', '나의 목표에 맞게'), icon: <User size={22} aria-hidden /> }] : []),
        { value: 'free_trial', label: t('Free trial', '무료 체험'), note: t('A first meeting at no cost', '부담 없이 첫 만남'), icon: <Gift size={22} aria-hidden /> },
      ] },
    { key: 'level' as const, title: t('What is your Korean level?', '내 한국어 수준은 어느 정도인가요?'), hint: t('Pick the closest one. Not sure? Choose “any level”.', '가장 가까운 것을 고르세요. 잘 모르겠으면 “모든 레벨”을 고르세요.'), any: t('Any level', '모든 레벨'),
      // From the first steps up; lessons open to every level come last.
      options: [...(open?.levels ?? [])].sort((a, b) => rank(a) - rank(b)).map(value => ({ value, label: value, note: value === '누구나' ? t('Lessons open to every level', '수준과 관계없이 들을 수 있는 수업') : '', icon: <Sparkles size={22} aria-hidden /> })) },
    { key: 'category' as const, title: t('What would you like to learn?', '무엇을 배우고 싶나요?'), hint: t('Choose a topic you enjoy.', '좋아하는 주제를 골라 보세요.'), any: t('Any topic', '모든 주제'),
      options: [...(open?.categories ?? [])].sort(byPopularity).map(value => ({ value, label: value, note: '', icon: <BookOpen size={22} aria-hidden /> })) },
  ];
  const now = steps[step], picked = choice[now.key], waiting = step > 0 && !open;
  const pick = (value: string) => {
    const next = { ...choice, [now.key]: value };
    setChoice(next); moved.current = true;
    if (step < steps.length - 1) setStep(step + 1);
    else onDone({ type: next.type || 'all', level: next.level ?? ANY, category: next.category ?? ANY });
  };
  const optionClass = (on: boolean) => 'flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-colors ' + (on ? 'border-primary bg-primary/10' : 'border-outline-variant/40 bg-white hover:border-primary');
  return <section aria-label={t('Find a lesson step by step', '단계별로 수업 찾기')} className="my-6 rounded-3xl border border-outline-variant/40 bg-white p-5 shadow-sm sm:p-8" data-lesson-finder={step + 1}>
    <ol className="flex items-center gap-2" aria-label={t('Steps', '단계')}>{steps.map((item, index) => { const done = index < step, current = index === step;
      return <li key={item.key} className="flex min-w-0 flex-1 items-center gap-2" aria-current={current ? 'step' : undefined}>
        <span className={'grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ' + (done ? 'bg-primary text-on-primary' : current ? 'bg-primary text-on-primary ring-4 ring-primary/20' : 'bg-surface-container text-on-surface-variant')}>{done ? <Check size={16} aria-hidden /> : index + 1}</span>
        <span className={'hidden truncate text-sm sm:block ' + (current ? 'font-bold text-on-surface' : 'text-on-surface-variant')}>{[t('How', '방식'), t('Level', '레벨'), t('Topic', '주제')][index]}</span>
        {index < steps.length - 1 && <span aria-hidden className={'h-0.5 min-w-3 flex-1 rounded-full ' + (done ? 'bg-primary' : 'bg-outline-variant/40')} />}
      </li>; })}</ol>
    <p className="mt-6 text-xs font-bold tracking-wide text-primary">{t('Step ' + (step + 1) + ' of ' + steps.length, steps.length + '단계 중 ' + (step + 1) + '단계')}</p>
    <h2 ref={heading} tabIndex={-1} className="mt-1 text-xl font-bold leading-snug outline-none sm:text-2xl">{now.title}</h2>
    <p className="mt-1 text-sm text-on-surface-variant">{now.hint}</p>
    {waiting ? <p role="status" className="mt-6 py-6 text-sm text-on-surface-variant">{t('Loading the choices…', '선택지를 불러오고 있어요…')}</p>
      : <div className="mt-5 grid gap-3 sm:grid-cols-2" role="group" aria-label={now.title}>
        {now.options.map(option => <button key={option.value} type="button" aria-pressed={picked === option.value} onClick={() => pick(option.value)} className={optionClass(picked === option.value)} data-finder-option={option.value}>
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">{option.icon}</span>
          <span className="min-w-0 flex-1"><strong className="block text-base">{option.label}</strong>{option.note && <span className="mt-0.5 block text-xs text-on-surface-variant">{option.note}</span>}</span>
          <ArrowRight size={18} aria-hidden className="shrink-0 text-on-surface-variant" /></button>)}
        <button type="button" aria-pressed={picked === ANY} onClick={() => pick(ANY)} className={optionClass(picked === ANY)} data-finder-option="any">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-surface-container text-on-surface-variant"><Shapes size={22} aria-hidden /></span>
          <span className="min-w-0 flex-1"><strong className="block text-base">{now.any}</strong></span>
          <ArrowRight size={18} aria-hidden className="shrink-0 text-on-surface-variant" /></button>
      </div>}
    <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/30 pt-4">
      {step > 0 ? <button type="button" onClick={() => { moved.current = true; setStep(step - 1); }} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant/40 px-4 text-sm font-semibold" data-finder-back=""><ArrowLeft size={16} aria-hidden />{t('Back', '이전')}</button> : <span />}
      <button type="button" onClick={onSkip} className="min-h-11 px-2 text-sm font-semibold text-primary" data-finder-skip="">{t('Skip and see every lesson', '건너뛰고 전체 수업 보기')}</button>
    </div>
  </section>;
}
