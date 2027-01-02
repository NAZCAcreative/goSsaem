'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { MY_ROOM } from '@/lib/campus/campus-menu';
import { loadCharacterKit } from '@/lib/campus/character-stage';
import { PLANT_LESSON_STAGES, PLANT_STAGES, PLANT_TEST_STAGES } from '@/lib/campus/my-room';
import { plantPictures } from '@/lib/campus/plant3d';
import styles from './PlantStages.module.css';

/** The seasons of the plant's life: which stages belong to each. */
const SEASONS = [{ key: 'sprout', from: 0, to: 12 }, { key: 'tree', from: 13, to: 20 }, { key: 'blossom', from: 21, to: 25 }, { key: 'fruit', from: 26, to: 30 }] as const;

/** All thirty stages of the plant side by side, with one of them shown large. */
export function PlantStages({ now }: { /** The stage the reader's own plant has reached, when they came from their room. */ now: number | null }) {
  const { t } = useSchoolLanguage();
  const [pictures, setPictures] = useState<string[] | null>(null), [failed, setFailed] = useState(false), [shown, setShown] = useState(now ?? 0);
  useEffect(() => {
    let live = true;
    void loadCharacterKit().then(kit => { if (live) setPictures(plantPictures(kit)); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);
  const names = { sprout: t('Sprout', '새싹'), tree: t('Young tree', '어린 나무'), blossom: t('Blossom', '꽃'), fruit: t('Fruit', '열매') };
  const season = SEASONS.find(item => shown >= item.from && shown <= item.to)!;
  const how = shown === 0 ? t('The sprout every student starts with.', '처음 방에 들어오면 만나는 새싹이에요.')
    : shown <= PLANT_LESSON_STAGES ? t('Reached after ' + shown + (shown === 1 ? ' lesson.' : ' lessons.'), '수업을 ' + shown + '번 들으면 여기까지 자라요.')
    : t('Reached with ' + PLANT_LESSON_STAGES + ' lessons and ' + (shown - PLANT_LESSON_STAGES) + (shown - PLANT_LESSON_STAGES === 1 ? ' test. Tests are not open yet.' : ' tests. Tests are not open yet.'), '수업 ' + PLANT_LESSON_STAGES + '번에 테스트 ' + (shown - PLANT_LESSON_STAGES) + '번을 더하면 여기까지 자라요. 테스트는 아직 준비 중이에요.');
  return <main className={styles.page} data-plant-stages="">
    <Link href={MY_ROOM} prefetch={false} className={styles.back}><ArrowLeft size={18} aria-hidden />{t('My Dorm', '기숙사')}</Link>
    <div className={styles.head}>
      <h1>{t('How the plant grows', '화분이 자라는 30단계')}</h1>
      <p>{t('The plant in your room grows one stage with each lesson up to stage ' + PLANT_LESSON_STAGES + ', and the last ' + PLANT_TEST_STAGES + ' stages with tests. Friends who visit see it too.', '기숙사 화분은 수업을 들을 때마다 한 단계씩 ' + PLANT_LESSON_STAGES + '단계까지 자라고, 마지막 ' + PLANT_TEST_STAGES + '단계는 테스트로 자라요. 놀러 온 친구도 볼 수 있어요.')}</p>
    </div>
    {failed ? <p className={styles.wait} role="alert">{t('The plant could not be drawn on this device.', '이 기기에서는 화분을 그리지 못했어요.')}</p>
      : !pictures ? <p className={styles.wait} role="status">{t('Drawing the plant…', '화분을 그리는 중…')}</p>
      : <div className={styles.body}>
        <section className={styles.big} aria-live="polite">
          {/* eslint-disable-next-line @next/next/no-img-element -- a picture drawn on this device, not a file */}
          <img src={pictures[shown]} alt={t('The plant at stage ' + shown, shown + '단계의 화분')} width={320} height={320} />
          <div className={styles.step}>
            <button type="button" onClick={() => setShown(Math.max(0, shown - 1))} disabled={shown === 0} aria-label={t('Earlier stage', '이전 단계')}><ChevronLeft size={22} aria-hidden /></button>
            <p><b>{shown === 0 ? t('Start', '시작') : t('Stage ' + shown, shown + '단계')}</b><span>{names[season.key]}{now === shown && <em>{t('My plant now', '지금 내 화분')}</em>}</span></p>
            <button type="button" onClick={() => setShown(Math.min(PLANT_STAGES, shown + 1))} disabled={shown === PLANT_STAGES} aria-label={t('Later stage', '다음 단계')}><ChevronRight size={22} aria-hidden /></button>
          </div>
          <p className={styles.how}>{how}</p>
        </section>
        <div className={styles.all}>{SEASONS.map(item => <section key={item.key}>
          <h2>{names[item.key]}<small>{item.from === 0 ? t('Start to stage ' + item.to, '시작 ~ ' + item.to + '단계') : t('Stages ' + item.from + ' to ' + item.to, item.from + ' ~ ' + item.to + '단계')}</small></h2>
          <ul>{pictures.slice(item.from, item.to + 1).map((src, index) => { const stage = item.from + index; return <li key={stage}>
            <button type="button" onClick={() => setShown(stage)} aria-pressed={shown === stage} data-now={now === stage || undefined} data-plant-stage={stage}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a picture drawn on this device, not a file */}
              <img src={src} alt="" width={120} height={120} loading="lazy" />
              <span>{stage === 0 ? t('Start', '시작') : stage}</span>
            </button></li>; })}</ul>
        </section>)}</div>
      </div>}
  </main>;
}
