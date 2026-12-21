'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useUiLanguage } from '@/lib/i18n/language';

export function StudentTeacherVote({ student, teacher }: { student: string; teacher: string }) {
  const { t } = useUiLanguage();
  const cache = useQueryClient();
  const key = ['student-teacher-vote', student];
  const choice = useQuery({ queryKey: key, queryFn: async () => {
    const { data, error } = await createClient().rpc('my_student_teacher_vote');
    if (error) throw error;
    return data ?? null;
  } });
  const vote = useMutation({ mutationFn: async () => {
    const { error } = await createClient().rpc('vote_student_teacher', { p_teacher: teacher });
    if (error) throw error;
  }, onSuccess: () => cache.setQueryData(key, teacher) });
  const selected = choice.data === teacher;
  return <section className="mx-container-margin mt-5 rounded-xl bg-primary-container/25 p-4">
    <h2 className="font-bold">{t('Students’ choice', '학생들이 뽑은 쌤')}</h2>
    <p className="my-2 text-sm">{t('Choose one teacher each month. You can change your choice until the end of the month in Korea.', '고마웠던 선생님 한 분에게 이달의 표를 보내세요. 한국 시간으로 월말까지 선택을 바꿀 수 있어요.')}</p>
    {choice.isError ? <button className="min-h-11 underline" onClick={() => void choice.refetch()}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">refresh</span>{t('Reload my vote', '내 투표 다시 불러오기')}</button> :
      <button className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 font-semibold text-on-primary disabled:opacity-70"
        disabled={choice.isPending || vote.isPending || selected} aria-pressed={selected} onClick={() => vote.mutate()}>
        <Heart size={16} aria-hidden />{selected ? t('My choice this month', '이달에 내가 뽑은 쌤') : choice.data ? t('Change my vote to this teacher', '이 쌤으로 투표 변경') : t('Vote for this teacher', '이달의 쌤으로 추천')}</button>}
    {vote.isError && <p role="alert">{t('Could not save your vote. Please try again.', '투표하지 못했어요. 다시 시도해 주세요.')}</p>}
  </section>;
}
