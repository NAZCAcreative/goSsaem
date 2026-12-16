'use client';

import { useEffect, useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { actionClass, fieldClass } from '@/components/shared/ServicePage';
import { createClient } from '@/lib/supabase/client';

const OPTIONS = ['slim', 'all'] as const;
type Option = (typeof OPTIONS)[number];

/** Whether every character is drawn slim, or each in the build its owner chose. */
export function AvatarBuildsForm() {
  const { t } = useUiLanguage();
  const [saved, setSaved] = useState<Option | null>(null);
  const [choice, setChoice] = useState<Option>('slim');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const names: Record<Option, string> = { slim: t('Slim only', '슬림만'), all: t('All builds open', '모든 체형 열기') };
  useEffect(() => {
    let live = true;
    void createClient().rpc('campus_avatar_builds').then(({ data }) => {
      const value = OPTIONS.find(option => option === data) ?? 'slim';
      if (live) { setSaved(value); setChoice(value); }
    });
    return () => { live = false; };
  }, []);
  async function save() {
    setBusy(true); setNote('');
    const { error } = await createClient().rpc('admin_set_avatar_builds', { p_mode: choice });
    setBusy(false);
    if (error) { setNote(t('The setting could not be saved.', '설정을 저장하지 못했습니다.')); return; }
    setSaved(choice);
    setNote(t('Saved. People see it the next time a page loads.', '저장했습니다. 화면을 다음에 열 때부터 보입니다.'));
  }
  return <section className="space-y-4" data-avatar-builds="">
    <h2 className="text-xl font-bold">{t('Avatar builds', '아바타 체형')}</h2>
    <p>{t('Slim only draws every character with the slim build. Opening all builds shows each character in the build its owner chose and lets people choose one.', '슬림만으로 두면 모든 캐릭터가 슬림 체형으로 보입니다. 모든 체형을 열면 각자 고른 체형으로 보이고, 체형을 고를 수 있습니다.')}</p>
    <div className="flex flex-wrap items-center gap-3">
      <select className={fieldClass} value={choice} disabled={saved === null || busy} onChange={event => setChoice(event.target.value as Option)} aria-label={t('Avatar builds', '아바타 체형')}>
        {OPTIONS.map(option => <option key={option} value={option}>{names[option]}</option>)}
      </select>
      <button type="button" className={actionClass} disabled={saved === null || busy || choice === saved} onClick={() => void save()}>{t('Save', '저장')}</button>
    </div>
    <p role="status">{note}</p>
  </section>;
}
