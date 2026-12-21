'use client';

import { useEffect, useState } from 'react';
import { useUiLanguage } from '@/lib/i18n/language';
import { createClient } from '@/lib/supabase/client';
import { readSitePlaces, setSitePlaces, type SitePlace, type SitePlaces } from '@/lib/sitePlaces';
import { noteError } from '@/lib/errorLog';

/** Whether the map worlds are open: the teachers' GoSsaem World and the students' plaza. A closed one is left out of every menu. */
export function SitePlacesSetting() {
  const { t } = useUiLanguage();
  const [places, setPlaces] = useState<SitePlaces | null>(null), [busy, setBusy] = useState<SitePlace | null>(null), [note, setNote] = useState(''), [bad, setBad] = useState(false);
  useEffect(() => {
    let live = true;
    void createClient().rpc('site_places').then(({ data, error }) => {
      if (!live) return;
      if (error) { setBad(true); setNote(t('The setting could not be loaded.', '설정을 불러오지 못했습니다.') + ' (' + (error.code || error.message) + ')'); } else setPlaces(readSitePlaces(data));
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function choose(place: SitePlace, next: boolean) {
    if (busy || !places || places[place] === next) return;
    setBusy(place); setNote(''); setBad(false);
    const { data, error } = await createClient().rpc('admin_site_place_set', { p_place: place, p_open: next });
    setBusy(null);
    if (error || !data) {
      setBad(true); setNote(t('The setting could not be saved.', '설정을 저장하지 못했습니다.') + (error ? ' (' + (error.code || '') + ' ' + error.message + ')' : ''));
      noteError('page', 'Admin setting could not be saved: site_place ' + place, error ? { code: error.code, message: error.message, details: error.details, hint: error.hint } : 'no data');
      return;
    }
    const saved = readSitePlaces(data);
    setPlaces(saved); setSitePlaces(saved);
    setNote(next ? t('Saved. It is back in the menu.', '저장했습니다. 메뉴에 다시 나옵니다.') : t('Saved. It is left out of the menu, and its address leads back home.', '저장했습니다. 메뉴에서 빠지고, 주소로 들어와도 홈으로 돌아갑니다.'));
  }
  const rows: { place: SitePlace; icon: string; title: string; detail: string }[] = [
    { place: 'teacherWorld', icon: 'public', title: t('GoSsaem World (teachers)', '고쌤월드 (선생님)'), detail: t('The teachers’ map: staff room, counselling room, meeting room and roof garden. The resource board stays in the Lessons menu while this is closed.', '선생님이 돌아다니는 맵입니다: 교무실, 상담실, 회의실, 옥상 정원. 닫아 두어도 자료 나눔은 수업 메뉴에 남습니다.') },
    { place: 'plaza', icon: 'park', title: t('Plaza (students)', '광장 (학생)'), detail: t('The students’ map where they meet each other. While closed, a student’s home is their dorm room.', '학생들이 서로 만나는 맵입니다. 닫아 두면 학생의 홈은 기숙사 방입니다.') },
  ];
  return <section className="space-y-3" data-site-places="">
    <h2 className="text-xl font-bold">{t('Map worlds', '맵 공간 열기·닫기')}</h2>
    <p className="text-sm text-on-surface-variant">{t('A closed place is left out of every menu. Nothing in it is deleted.', '닫은 공간은 모든 메뉴에서 빠집니다. 안에 있던 내용은 지워지지 않습니다.')}</p>
    <div className="grid gap-3 md:grid-cols-2">
      {rows.map(row => {
        const open = places?.[row.place];
        return <div key={row.place} className="rounded-xl border border-outline-variant/40 bg-white p-4" data-site-place={row.place}>
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xl text-primary" aria-hidden="true">{row.icon}</span>
            <div className="min-w-0"><b className="block">{row.title}</b><span className="mt-1 block text-sm text-on-surface-variant">{row.detail}</span></div>
          </div>
          <div role="radiogroup" aria-label={row.title} className="mt-3 grid grid-cols-2 gap-2">
            {([[true, 'visibility', t('Open', '열기')], [false, 'visibility_off', t('Closed', '닫기')]] as [boolean, string, string][]).map(([value, icon, label]) =>
              <button key={String(value)} type="button" role="radio" aria-checked={open === value} disabled={!places || busy !== null} onClick={() => void choose(row.place, value)} data-site-place-choice={String(value)}
                className={'flex min-h-11 items-center justify-center gap-1.5 rounded-lg border-2 px-3 text-sm font-semibold transition-colors disabled:opacity-60 ' + (open === value ? 'border-primary bg-primary text-white' : 'border-outline-variant/40 bg-white hover:border-primary/60')}>
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">{icon}</span>{label}</button>)}
          </div>
        </div>;
      })}
    </div>
    {note && <p role={bad ? 'alert' : 'status'} className={'text-sm ' + (bad ? 'text-error' : 'text-primary')}>{note}</p>}
  </section>;
}
