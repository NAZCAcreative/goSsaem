'use client';

/* eslint-disable @next/next/no-img-element -- Small fixed-size map thumbnails. */
import { BookOpen, Coffee, DoorOpen, Lock, MapPin } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { campusRooms } from '@/lib/campus/rooms';
import { ENTRANCES, type EntranceId } from '@/lib/campus/plaza-map';
import styles from './CampusHud.module.css';

/**
 * Maps of the campus. The café and library are entered through their doors on the plaza;
 * the classroom opens to full students once its map exists, and the other rooms are announced as coming.
 */
export function CampusMapList({ fullStudent, visited, onWalk, onLockedClassroom }: {
  fullStudent: boolean; visited: EntranceId[]; onWalk: (id: EntranceId) => void; onLockedClassroom: () => void;
}) {
  const { t } = useSchoolLanguage();
  const soon = t('Coming soon', '준비 중');
  return <div className={styles.maps} data-campus-maps="">
    <ul className={styles.mapList}>
      <li><div className={styles.map} aria-current="true" data-map="plaza">
        <img src="/campus/maps/plaza/thumb.webp" alt="" />
        <span><b>{t('Campus Plaza', '캠퍼스 광장')}</b><small><MapPin size={11} aria-hidden />{t('You are here', '지금 여기')}</small></span>
      </div></li>
      <li><button type="button" className={styles.map} data-map="classroom" data-locked={fullStudent ? undefined : ''} onClick={() => onWalk('classroom')}>
        {fullStudent ? <img src="/campus/maps/classroom/thumb.webp" alt="" /> : <i className={styles.classroomThumb} aria-hidden><Lock size={15} /></i>}
        <span><b>{t('Classroom', '교실')}</b>
          <small>{fullStudent ? t('Through the main hall', '본관 안에 있어요') : t('Opens after your first paid lesson', '첫 유료 수업을 들으면 열려요')}</small></span>
      </button></li>
      {campusRooms.filter(room => room.id === 'cafe' || room.id === 'library').map(room => <li key={room.id}>
        <button type="button" className={styles.map} data-map={room.id} onClick={() => onWalk(room.id as EntranceId)}>
          <img src={'/campus/maps/' + room.id + '/thumb.webp'} alt="" />
          <span><b>{t(room.name, room.ko)}</b><small><DoorOpen size={11} aria-hidden />{t('Walk in through the door', '문으로 걸어 들어가요')}</small></span>
        </button>
      </li>)}
      {campusRooms.filter(room => room.id !== 'plaza' && room.id !== 'cafe' && room.id !== 'library').map(room => <li key={room.id}>
        <div className={styles.map} data-map={room.id} data-soon="" aria-disabled="true">
          <img src={'/campus/rooms/' + room.id + '.webp'} alt="" />
          <span><b>{t(room.name, room.ko)}</b><small>{soon}</small></span>
        </div>
      </li>)}
    </ul>
    <div className={styles.places}>
      <h4>{t('Places in the plaza', '광장 안 장소')}<span>{visited.length} / {Object.keys(ENTRANCES).length}</span></h4>
      <div>{Object.values(ENTRANCES).map(door => {
        const Icon = door.id === 'cafe' ? Coffee : door.id === 'gate' ? DoorOpen : BookOpen;
        return <button key={door.id} type="button" data-walk-to={door.id} data-visited={visited.includes(door.id) || undefined} onClick={() => onWalk(door.id)}>
          <Icon size={14} aria-hidden />{t(door.en, door.ko)}</button>;
      })}</div>
    </div>
  </div>;
}
