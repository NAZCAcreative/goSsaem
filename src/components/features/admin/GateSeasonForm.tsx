'use client';

import { useEffect, useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { actionClass, fieldClass } from '@/components/shared/ServicePage';
import { createClient } from '@/lib/supabase/client';

const OPTIONS = ['auto', 'spring', 'summer', 'autumn', 'winter'] as const;
type Option = (typeof OPTIONS)[number];

/** Which season the school gate is painted in: the Korean calendar, or one season pinned by an admin. */
export function GateSeasonForm() {
  const { t } = useUiLanguage();
  const [saved, setSaved] = useState<Option | null>(null);
  const [choice, setChoice] = useState<Option>('auto');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const names: Record<Option, string> = {
    auto: t('Follow the calendar (Korea)', '달력에 맞추기 (한국 기준)'), spring: t('Spring', '봄'), summer: t('Summer', '여름'), autumn: t('Autumn', '가을'), winter: t('Winter', '겨울'),
  };
  useEffect(() => {
    let live = true;
    void createClient().rpc('campus_gate_season').then(({ data }) => {
      const value = OPTIONS.find(option => option === data) ?? 'auto';
      if (live) { setSaved(value); setChoice(value); }
    });
    return () => { live = false; };
  }, []);
  async function save() {
    setBusy(true); setNote('');
    const { error } = await createClient().rpc('admin_set_gate_season', { p_season: choice });
    setBusy(false);
    if (error) { setNote(t('The season could not be saved.', '계절을 저장하지 못했습니다.')); return; }
    setSaved(choice);
    setNote(t('Saved. Visitors see it the next time the gate loads.', '저장했습니다. 교문을 다음에 열 때부터 보입니다.'));
  }
  return <section className="space-y-4" data-gate-season="">
    <h2 className="text-xl font-bold">{t('School gate season', '교문 계절')}</h2>
    <p>{t('Choose how the school gate looks to everyone who arrives.', '방문객과 학생이 처음 만나는 교문의 계절을 고릅니다.')}</p>
    <div className="flex flex-wrap items-center gap-3">
      <select className={fieldClass} value={choice} disabled={saved === null || busy} onChange={event => setChoice(event.target.value as Option)} aria-label={t('School gate season', '교문 계절')}>
        {OPTIONS.map(option => <option key={option} value={option}>{names[option]}</option>)}
      </select>
      <button type="button" className={actionClass} disabled={saved === null || busy || choice === saved} onClick={() => void save()}>{t('Save', '저장')}</button>
      <a className="underline" href={'/student?season=' + (choice === 'auto' ? '' : choice)} target="_blank" rel="noreferrer">{t('Preview', '미리 보기')}</a>
    </div>
    <p role="status">{note}</p>
  </section>;
}
