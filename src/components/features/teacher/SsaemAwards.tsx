'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Trophy } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useUiLanguage } from '@/lib/i18n/language';
import { teacherNickname } from '@/lib/i18n/teacher-format';

type AwardResult = { month: string; winners: { category: 'peer' | 'student'; id: string; name: string; votes: number }[] };

function useAwards(month = '') {
  return useQuery({
    queryKey: ['ssaem-awards', month],
    queryFn: async () => {
      const { data, error } = await createClient().rpc('monthly_ssaem_awards', { p_month: month ? month + '-01' : null });
      if (error) throw error;
      return data as unknown as AwardResult;
    },
  });
}

export function SsaemAwards({ standalone = false }: { standalone?: boolean }) {
  const { t, lang } = useUiLanguage();
  const [month, setMonth] = useState('');
  const latest = useAwards();
  const result = useAwards(month);
  const lastMonth = latest.data?.month.slice(0, 7);
  const Title = standalone ? 'h1' : 'h2';
  return <section className="my-4 rounded-2xl border border-[#d9c99d] bg-[#fffaf0] p-4 text-[#284637] sm:p-6" aria-label={t('Monthly teacher awards', '월간 쌤 Awards')}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Title className="flex items-center gap-2 text-xl font-bold"><Trophy size={22} color="#966829" aria-hidden />{t('Monthly Teacher Awards', '월간 쌤 Awards')}</Title>
      {lastMonth && <label className="flex items-center gap-2 text-sm">{t('Award month', '수상 월')}
        <input type="month" className="min-h-11 rounded-lg border bg-white px-2" max={lastMonth} value={month || lastMonth}
          onChange={e => { if (e.target.validity.valid) setMonth(e.target.value); }} /></label>}
    </div>
    <p className="mt-2 text-sm">{t('Meet the teachers recognized by colleagues and students each month. Tied teachers share the award.', '동료와 학생에게 힘이 되어준 선생님을 매월 소개합니다. 추천 수가 같으면 함께 수상해요.')}</p>
    {result.isPending ? <p role="status">{t('Loading awards…', '수상 결과를 불러오는 중…')}</p> : result.isError ? <p role="alert">
      {t('Could not load awards.', '수상 결과를 불러오지 못했어요.')} <button className="min-h-11 underline" onClick={() => void result.refetch()}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">refresh</span>{t('Retry', '다시 시도')}</button></p> :
      <div className="mt-4 grid gap-3 sm:grid-cols-2">{(['peer', 'student'] as const).map(category => {
        const winners = result.data.winners.filter(w => w.category === category);
        return <article key={category} className="rounded-xl bg-white p-4">
          <h3 className="font-bold">{category === 'peer' ? t('Teachers’ choice', '쌤들이 뽑은 쌤') : t('Students’ choice', '학생들이 뽑은 쌤')}</h3>
          <p className="mt-1 text-sm sm:text-xs text-on-surface-variant">{category === 'peer' ? t('Recommendations earned by shared teaching materials', '교무실에 나눈 자료가 받은 동료 추천 합계') : t('Monthly votes from students', '학생들이 이달의 선생님에게 직접 보낸 표')}</p>
          {winners.length ? <ul>{winners.map(w => <li className="mt-2 flex flex-wrap items-baseline justify-between gap-2" key={w.id}>
            <Link href={'/teachers/' + w.id} translate="no" className="font-semibold underline">{lang === 'ko' ? teacherNickname(w.name) : w.name}</Link>
            <span className="text-sm">{t(w.votes + ' votes', '추천 ' + w.votes + '표')}</span></li>)}</ul> :
            <p className="mt-2 text-sm">{t('No award this month.', '이달에는 수상자가 없어요.')}</p>}
          {category === 'student' && <Link href="/student/teachers" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline">{t('Find a teacher to vote for', '추천할 선생님 찾기')}</Link>}
        </article>;
      })}</div>}
  </section>;
}

export function GateAwards() {
  const { t, lang } = useUiLanguage();
  const latest = useAwards();
  const names = [...new Set(latest.data?.winners.map(w => lang === 'ko' ? teacherNickname(w.name) : w.name))].join(' · ');
  return <Link href="/awards" aria-label={t('Monthly Teacher Awards', '월간 쌤 Awards')}
    className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg px-1 text-sm font-bold text-[#77541c] max-[430px]:flex-col max-[430px]:gap-0 max-[430px]:text-xs">
    <Trophy size={18} aria-hidden /><span className="text-left leading-tight">Awards
      {names && <strong translate="no" title={names} className="hidden max-w-32 truncate text-sm sm:text-xs xl:block">{names}</strong>}</span></Link>;
}
