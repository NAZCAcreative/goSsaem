'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Clock, DoorOpen, GraduationCap, Lock, MapPin, X } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { WORLD_MAP, WORLD_PLACES, worldRoute, worldVisit, type WorldPlace, type WorldPlaceId, type WorldVisit } from '@/lib/campus/world-map';
import styles from './CampusWorld.module.css';

/**
 * The whole campus, opened from the minimap. Pick an open place to go there;
 * places that are not open yet sit under a haze with a lock or a clock.
 */
export function CampusWorldMap({ here, guest = false, full = false, onEnrol, onClose }: { here: WorldPlaceId; guest?: boolean; full?: boolean; onEnrol?: () => void; onClose: () => void }) {
  const { t } = useSchoolLanguage();
  const router = useRouter();
  const [picked, setPicked] = useState<{ place: WorldPlace; visit: WorldVisit } | null>(null);
  const [going, setGoing] = useState<WorldPlace | null>(null);
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    sheet.current?.focus();
    // On a phone the painting is wider than the screen: start where you are standing.
    sheet.current?.querySelector('[data-visit=here]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  function pick(place: WorldPlace) {
    const visit = worldVisit(place, here, guest, full), route = worldRoute(place, here);
    setPicked({ place, visit });
    if (visit !== 'go' || !route || going) return;
    setGoing(place);
    window.setTimeout(() => router.push(route), 420);
  }

  const name = (place: WorldPlace) => t(place.en, place.ko);
  const note = !picked ? t('Pick a place to go there.', '가고 싶은 곳을 누르면 이동해요.')
    : picked.visit === 'here' ? t('You are here: ' + picked.place.en + '.', '지금 ' + picked.place.ko + '에 있어요.')
    : picked.visit === 'soon' ? t(picked.place.en + ' is opening soon.', picked.place.ko + ' 구역은 곧 열려요.')
    : picked.visit === 'student' ? t('The main hall classrooms open when you book a lesson.', '수업을 신청하면 본관 교실에 들어갈 수 있어요.')
    : picked.visit === 'enrol' ? t('Enrol for free to go inside.', '무료로 입학하면 들어갈 수 있어요.')
    : picked.visit === 'inside' ? t('You are already past the gate.', '이미 교문을 지나 들어왔어요.')
    : t('Heading to ' + picked.place.en + '…', picked.place.ko + '(으)로 가는 중…');

  return <UiCopy><div className={styles.worldScrim} data-campus-world={here} onPointerDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div ref={sheet} className={styles.worldSheet} role="dialog" aria-modal="true" aria-labelledby="campus-world-title" tabIndex={-1}>
      <header className={styles.worldHead}>
        <h2 id="campus-world-title"><MapPin size={17} aria-hidden />{t('GO SSAEM campus map', '고쌤 캠퍼스 전체 지도')}</h2>
        <button type="button" onClick={onClose} aria-label={t('Close the map', '지도 닫기')}><X size={18} /></button>
      </header>
      <div className={styles.worldScroll}>
        <div className={styles.worldMap} style={{ aspectRatio: WORLD_MAP.width + ' / ' + WORLD_MAP.height, backgroundImage: 'url(' + WORLD_MAP.image + ')' }}>
          {WORLD_PLACES.map(place => place.fog && <i key={place.id} className={styles.fog} aria-hidden="true" style={{
            left: (place.fog.x - place.fog.rx) / WORLD_MAP.width * 100 + '%', top: (place.fog.y - place.fog.ry) / WORLD_MAP.height * 100 + '%',
            width: place.fog.rx * 2 / WORLD_MAP.width * 100 + '%', height: place.fog.ry * 2 / WORLD_MAP.height * 100 + '%' }} />)}
          {WORLD_PLACES.map(place => {
            const visit = worldVisit(place, here, guest, full);
            return <button key={place.id} type="button" className={styles.pin} data-world-place={place.id} data-visit={visit} aria-current={visit === 'here' ? 'location' : undefined}
              style={{ left: place.x / WORLD_MAP.width * 100 + '%', top: place.y / WORLD_MAP.height * 100 + '%' }} onClick={() => pick(place)}>
              {visit === 'here' ? <MapPin size={14} aria-hidden /> : visit === 'soon' ? <Clock size={13} aria-hidden /> : visit === 'student' || visit === 'enrol' ? <Lock size={13} aria-hidden /> : null}
              {name(place)}
              {visit === 'here' && <small>{t('You', '나')}</small>}
              {visit === 'soon' && <small>{t('Soon', '준비 중')}</small>}
            </button>;
          })}
        </div>
      </div>
      <footer className={styles.worldFoot}>
        <p role="status" aria-live="polite">{note}</p>
        {picked?.visit === 'enrol' && onEnrol && <button type="button" className={styles.worldEnrol} onClick={() => { onClose(); onEnrol(); }}><GraduationCap size={16} aria-hidden />{t('Enrol', '입학하기')}</button>}
        <ul aria-label={t('Legend', '범례')}>
          <li data-key="open">{t('Open', '갈 수 있음')}</li>
          <li data-key="locked"><Lock size={11} aria-hidden />{guest ? t('After enrolling', '입학 후') : t('After booking', '수업 신청 후')}</li>
          <li data-key="soon"><Clock size={11} aria-hidden />{t('Soon', '준비 중')}</li>
        </ul>
      </footer>
    </div>
    {going && <div className={styles.travel} role="status"><span><DoorOpen size={20} aria-hidden />{t('Heading to ' + going.en + '…', going.ko + '(으)로 가는 중…')}</span></div>}
  </div></UiCopy>;
}
