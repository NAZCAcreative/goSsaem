'use client';

import { useEffect, useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { createClient } from '@/lib/supabase/client';
import { setOneOnOneOpen } from '@/lib/oneOnOne';
import { noteError } from '@/lib/errorLog';

/** Whether teachers may open one-to-one lessons and students find them. Lessons that already exist are not touched. */
export function OneOnOneSetting() {
  const { t } = useUiLanguage();
  const [open, setOpen] = useState<boolean | null>(null), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [bad, setBad] = useState(false);
  useEffect(() => {
    let live = true;
    void createClient().rpc('one_on_one_open').then(({ data, error }) => {
      if (!live) return;
      if (error) { setBad(true); setNote(t('The setting could not be loaded.', '설정을 불러오지 못했습니다.') + ' (' + (error.code || error.message) + ')'); } else setOpen(data === true);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function choose(next: boolean) {
    if (busy || open === null || next === open) return;
    setBusy(true); setNote(''); setBad(false);
    const { data, error } = await createClient().rpc('admin_one_on_one_set', { p_open: next });
    setBusy(false);
    if (error || typeof data !== 'boolean') {
      setBad(true); setNote(t('The setting could not be saved.', '설정을 저장하지 못했습니다.') + (error ? ' (' + (error.code || '') + ' ' + error.message + ')' : ''));
      noteError('page', 'Admin setting could not be saved: one_on_one_open', error ? { code: error.code, message: error.message, details: error.details, hint: error.hint } : 'no data');
      return;
    }
    setOpen(data); setOneOnOneOpen(data);
    setNote(data ? t('Saved. Teachers can open one-to-one lessons, and students can find them.', '저장했습니다. 선생님이 1:1 수업을 열 수 있고, 학생 수업 찾기에도 나옵니다.') : t('Saved. One-to-one lessons are not offered; lessons already open stay as they are.', '저장했습니다. 1:1 수업을 새로 열 수 없고 수업 찾기에서도 빠집니다. 이미 열린 수업은 그대로입니다.'));
  }
  const options: [boolean, string, string][] = [
    [true, t('Offered', '허용'), t('Teachers can open one-to-one lessons; students see them in the lesson finder.', '선생님이 1:1 수업을 열 수 있고, 학생 수업 찾기에 1:1 수업이 나옵니다.')],
    [false, t('Not offered', '허용 안 함'), t('Group lessons only. One-to-one cannot be opened and is left out of the finder.', '그룹 수업만 운영합니다. 1:1 수업은 열 수 없고 수업 찾기에서도 빠집니다.')],
  ];
  return <section className="space-y-3" data-one-on-one="">
    <h2 className="text-xl font-bold">{t('One-to-one lessons', '1:1 수업 허용')}</h2>
    <div role="radiogroup" aria-label={t('One-to-one lessons', '1:1 수업 허용')} className="grid gap-2 md:grid-cols-2">
      {options.map(([value, title, detail]) => <button key={String(value)} type="button" role="radio" aria-checked={open === value} disabled={open === null || busy} onClick={() => void choose(value)} data-one-on-one-choice={String(value)}
        className={'min-h-11 rounded-xl border-2 p-4 text-left transition-colors disabled:opacity-60 ' + (open === value ? 'border-primary bg-primary/10' : 'border-outline-variant/40 bg-white hover:border-primary/60')}>
        <b className="block">{title}</b><span className="mt-1 block text-sm text-on-surface-variant">{detail}</span></button>)}
    </div>
    {note && <p role={bad ? 'alert' : 'status'} className={'text-sm ' + (bad ? 'text-error' : 'text-primary')}>{note}</p>}
  </section>;
}
