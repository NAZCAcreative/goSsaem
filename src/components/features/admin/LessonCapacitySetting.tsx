'use client';

import { useEffect, useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { actionClass, fieldClass } from '@/components/shared/ServicePage';
import { createClient } from '@/lib/supabase/client';
import { showConfirm } from '@/components/shared/AlertDialog';
import { noteError } from '@/lib/errorLog';

const SIZES = Array.from({ length: 19 }, (_, index) => index + 2);
/** Video seats a call has beside the teacher's (see CALL_SEATS): everyone sends their picture straight to everyone else. */
const VIDEO_STUDENTS = 7;
type Sizes = { everyone: number; own: number | null; /** Teachers with a number of their own. */ others?: number };

/**
 * How many students a group lesson may take. Without a teacher this is the number for every teacher; with one it is
 * that teacher's own number, or "the same as everyone". Teachers open lessons up to it; existing lessons keep their size.
 */
export function LessonCapacitySetting({ teacherId }: { teacherId?: string }) {
  const { t } = useUiLanguage();
  const [sizes, setSizes] = useState<Sizes | null>(null), [pick, setPick] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [bad, setBad] = useState(false);
  /** The reason as the server gave it, so a failure says what to look at (it is also written to the error log). */
  const why = (error: { code?: string; message?: string } | null) => error ? ' (' + [error.code === '42501' ? t('administrator access not confirmed, sign in again', '관리자 권한 확인 실패, 다시 로그인해주세요') : '', error.code, error.message].filter(Boolean).join(' · ') + ')' : '';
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
    if (error || !data) { setBad(true); setNote(t('The setting could not be saved.', '설정을 저장하지 못했습니다.') + why(error)); noteError('page', 'Admin setting could not be saved: lesson_capacity', error ? { code: error.code, message: error.message, details: error.details, hint: error.hint, picked: pick } : 'no data'); return; }
    show(data as Sizes);
    setNote(t('Saved. It applies to lessons opened from now on.', '저장했습니다. 지금부터 여는 수업에 적용됩니다.'));
  }
  /** One number for every teacher: everyone's number is set and each teacher's own is taken away. */
  async function applyAll() {
    if (busy || !sizes || teacherId || !pick) return;
    const own = sizes.others ?? 0;
    if (!await showConfirm(t('Apply up to ' + pick + ' students to every teacher?' + (own ? ' ' + own + ' teacher(s) with a number of their own will follow it too.' : '') + ' Lessons already open keep their size.',
      '모든 선생님의 그룹 수업 인원을 최대 ' + pick + '명으로 일괄 적용할까요?' + (own ? ' 개별 인원이 설정된 선생님 ' + own + '명도 이 숫자를 따르게 됩니다.' : '') + ' 이미 열린 수업의 인원은 바뀌지 않습니다.'))) return;
    setBusy(true); setNote(''); setBad(false);
    const { data, error } = await createClient().rpc('admin_lesson_capacity_apply_all', { p_capacity: Number(pick) });
    setBusy(false);
    if (error || !data) { setBad(true); setNote(t('It could not be applied.', '일괄 적용하지 못했습니다.') + why(error)); noteError('page', 'Admin setting could not be saved: lesson_capacity_all', error ? { code: error.code, message: error.message, details: error.details, hint: error.hint, picked: pick } : 'no data'); return; }
    show(data as Sizes);
    const cleared = Number((data as { cleared?: number }).cleared ?? 0);
    setNote(t('Applied to every teacher: up to ' + pick + '.' + (cleared ? ' ' + cleared + ' individual setting(s) were removed.' : ''), '모든 선생님에게 최대 ' + pick + '명을 적용했습니다.' + (cleared ? ' 개별 설정 ' + cleared + '건을 해제했습니다.' : '')));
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
      {!teacherId && <button type="button" className="min-h-11 rounded-xl border border-primary px-4 font-semibold text-primary hover:bg-primary/10 disabled:opacity-60" disabled={!sizes || busy} onClick={() => void applyAll()} data-lesson-capacity-all="">{t('Apply to every teacher', '모든 선생님에게 일괄 적용')}</button>}
    </div>
    <p className="text-sm text-on-surface-variant">{teacherId
      ? t('Leave it on “same as everyone” unless this teacher should take more or fewer students than the others.', '다른 선생님과 다르게 받을 때만 숫자를 고르세요. 평소에는 “전체 설정과 같게”로 둡니다.')
      : t('Teachers can open group lessons with up to this many students. One-to-one lessons are not affected, and lessons already open keep their size. A single teacher can be given a different number on their member page.', '선생님은 이 인원까지 그룹 수업을 열 수 있습니다. 1:1 수업과 이미 열린 수업의 인원은 바뀌지 않습니다. 특정 선생님만 다르게 하려면 회원 상세의 선생님 정보에서 지정하세요.')}</p>
    {!teacherId && sizes && <p className="text-sm text-on-surface-variant" data-lesson-capacity-others="">{(sizes.others ?? 0) > 0
      ? t((sizes.others ?? 0) + ' teacher(s) have a number of their own. “Apply to every teacher” puts them on this number too.', '개별 인원이 설정된 선생님이 ' + (sizes.others ?? 0) + '명 있습니다. “모든 선생님에게 일괄 적용”을 누르면 이 선생님들도 같은 인원을 따릅니다.')
      : t('Every teacher follows this number now.', '지금은 모든 선생님이 이 인원을 따릅니다.')}</p>}
    {Number(pick) > VIDEO_STUDENTS && <p role="note" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900" data-lesson-capacity-video="">{t('Video holds the teacher and ' + VIDEO_STUDENTS + ' students at once for now. In a lesson with more, the others can be in the classroom and chat, but cannot join the video until a seat is free.', '화상은 현재 선생님과 학생 ' + VIDEO_STUDENTS + '명까지 동시에 들어갑니다. 그보다 많은 수업에서는 나머지 학생이 교실 입장과 채팅은 되지만, 자리가 날 때까지 화상에는 들어가지 못합니다.')}</p>}
    {note && <p role={bad ? 'alert' : 'status'} className={'text-sm ' + (bad ? 'text-error' : 'text-primary')}>{note}</p>}
  </div>;
}
