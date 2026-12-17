'use client';

import { useEffect, useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { actionClass, fieldClass } from '@/components/shared/ServicePage';
import { createClient } from '@/lib/supabase/client';

const SIZES = [2, 3, 4, 5, 6, 7];
type Sizes = { everyone: number; own: number | null };

/**
 * How many students a group lesson may take. Without a teacher this is the number for every teacher; with one it is
 * that teacher's own number, or "the same as everyone". Teachers open lessons up to it; existing lessons keep their size.
 */
export function LessonCapacitySetting({ teacherId }: { teacherId?: string }) {
  const { t } = useUiLanguage();
  const [sizes, setSizes] = useState<Sizes | null>(null), [pick, setPick] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [bad, setBad] = useState(false);
  const show = (now: Sizes) => { setSizes(now); setPick(teacherId ? String(now.own ?? '') : String(now.everyone)); };
  useEffect(() => {
    let live = true;
    void createClient().rpc('admin_lesson_capacity', { p_teacher: teacherId ?? null }).then(({ data, error }) => {
      if (!live) return;
      if (error || !data) { setBad(true); setNote(t('The setting could not be loaded.', '설정을 불러오지 못했습니다.')); } else show(data as Sizes);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teacherId]);
  async function save() {
    if (busy || !sizes) return;
    setBusy(true); setNote(''); setBad(false);
    const { data, error } = await createClient().rpc('admin_lesson_capacity_set', { p_teacher: teacherId ?? null, p_capacity: pick ? Number(pick) : null });
    setBusy(false);
    if (error || !data) { setBad(true); setNote(t('The setting could not be saved.', '설정을 저장하지 못했습니다.')); return; }
    show(data as Sizes);
    setNote(t('Saved. It applies to lessons opened from now on.', '저장했습니다. 지금부터 여는 수업에 적용됩니다.'));
  }
  const unchanged = !sizes || pick === (teacherId ? String(sizes.own ?? '') : String(sizes.everyone));
  const id = 'lesson-capacity-' + (teacherId ?? 'everyone');
  return <div className="space-y-2" data-lesson-capacity={teacherId ?? 'everyone'}>
    <label className="block font-semibold" htmlFor={id}>{teacherId ? t('Students per group lesson, this teacher', '이 선생님의 그룹 수업 인원') : t('Students per group lesson, every teacher', '그룹 수업 인원 (전체 선생님)')}</label>
    <div className="flex flex-wrap items-center gap-2">
      <select id={id} className={fieldClass + ' max-w-[16rem]'} value={pick} disabled={!sizes || busy} onChange={event => { setPick(event.target.value); setNote(''); }}>
        {teacherId && <option value="">{t('Same as everyone (' + (sizes?.everyone ?? 2) + ')', '전체 설정과 같게 (' + (sizes?.everyone ?? 2) + '명)')}</option>}
        {SIZES.map(size => <option key={size} value={size}>{t('Up to ' + size, '최대 ' + size + '명')}</option>)}
      </select>
      <button type="button" className={actionClass} disabled={unchanged || busy} onClick={() => void save()}>{busy ? t('Saving…', '저장 중…') : t('Save', '저장')}</button>
    </div>
    <p className="text-sm text-on-surface-variant">{teacherId
      ? t('Leave it on “same as everyone” unless this teacher should take more or fewer students than the others.', '다른 선생님과 다르게 받을 때만 숫자를 고르세요. 평소에는 “전체 설정과 같게”로 둡니다.')
      : t('Teachers can open group lessons with up to this many students. One-to-one lessons are not affected, and lessons already open keep their size. A single teacher can be given a different number on their member page.', '선생님은 이 인원까지 그룹 수업을 열 수 있습니다. 1:1 수업과 이미 열린 수업의 인원은 바뀌지 않습니다. 특정 선생님만 다르게 하려면 회원 상세의 선생님 정보에서 지정하세요.')}</p>
    {note && <p role={bad ? 'alert' : 'status'} className={'text-sm ' + (bad ? 'text-error' : 'text-primary')}>{note}</p>}
  </div>;
}
