'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, Sprout } from 'lucide-react';
import { loadCharacterKit } from '@/lib/campus/character-stage';
import { plantPictures } from '@/lib/campus/plant3d';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { PLANT_LESSON_STAGES, PLANT_STAGES, PLANT_TEST_STAGES, plantStage } from '@/lib/campus/my-room';
import { SheetDialog } from './CampusLessonCall';
import { openOverRoom } from './RoomPages';
import hud from './CampusHud.module.css';
import styles from './MyRoom.module.css';

/**
 * What the plant of a room says about its owner: which of its thirty stages it has reached, and how. It is open to
 * whoever visits the room, so a friend can see how far the owner has come.
 */
export function PlantSheet({ attended, tests = 0, mine, ownerName, onClose }: { attended: number; tests?: number; mine: boolean; ownerName?: string; onClose: () => void }) {
  const { t } = useSchoolLanguage();
  const stage = plantStage(attended, tests), lessons = Math.min(attended, PLANT_LESSON_STAGES), passed = Math.min(tests, PLANT_TEST_STAGES);
  const line = stage === 0 ? t('A sprout has just come up. It grows with every lesson.', '새싹이 돋았어요. 수업을 들을 때마다 자라요.') : stage <= 3 ? t('A sprout has come up.', '새싹이 올라왔어요.')
    : stage <= 8 ? t('The leaves are opening, one after another.', '잎이 하나씩 나고 있어요.') : stage <= 12 ? t('The stem has grown tall.', '줄기가 훌쩍 자랐어요.')
    : stage <= 20 ? t('It has become a young tree.', '어린 나무가 되었어요.') : stage <= 25 ? t('The tree is in blossom.', '나무에 꽃이 피었어요.')
    : stage < PLANT_STAGES ? t('The tree is bearing fruit.', '나무에 열매가 열렸어요.') : t('A full-grown tree.', '다 자란 나무예요.');
  const count = t('Stage ' + stage + ' of ' + PLANT_STAGES, PLANT_STAGES + '단계 중 ' + stage + '단계');
  return <SheetDialog centered title={mine || !ownerName ? t('Your plant', '내 화분') : t(ownerName + '’s plant', ownerName + '님의 화분')} onClose={onClose}>
    <div className={styles.empty} data-room-plant-sheet={stage}><p>{line}</p>
      <p className={styles.note}><b>{count}</b></p>
      <div className={styles.growth} role="img" aria-label={count}>{Array.from({ length: PLANT_STAGES }, (_, index) => <i key={index} data-on={index < stage || undefined} data-test={index >= PLANT_LESSON_STAGES || undefined} />)}</div>
      <p className={styles.note}>{t('Lessons attended: ' + lessons + ' of ' + PLANT_LESSON_STAGES + '. The plant grows one stage with each lesson, up to stage ' + PLANT_LESSON_STAGES + '.', '들은 수업 ' + lessons + '/' + PLANT_LESSON_STAGES + ' · 수업을 한 번 들을 때마다 한 단계씩, ' + PLANT_LESSON_STAGES + '단계까지 자라요.')}</p>
      <p className={styles.note}>{t('Tests: ' + passed + ' of ' + PLANT_TEST_STAGES + '. The last ' + PLANT_TEST_STAGES + ' stages grow with tests, which are not open yet.', '테스트 ' + passed + '/' + PLANT_TEST_STAGES + ' · 마지막 ' + PLANT_TEST_STAGES + '단계는 테스트로 자라요. 테스트는 아직 준비 중이에요.')}</p>  <Link href={'/student/campus/plant?now=' + stage} prefetch={false} className={hud.ghost} data-room-plant-all="" onClick={event => { if (!mine || event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); onClose(); openOverRoom({ href: '/student/campus/plant?now=' + stage, title: t('How the plant grows', '화분이 자라는 30단계') }); }}><Sprout size={15} aria-hidden />{t('See all 30 stages', '30단계 모두 보기')}</Link>
    </div>
  </SheetDialog>;
}

/**
 * Shown once when the owner comes back to a plant that has grown since they last saw it: how it was and how it is now,
 * side by side, so a lesson attended is seen to have changed something.
 */
export function PlantGrew({ from, to, onClose, onLook }: { from: number; to: number; onClose: () => void; /** Open the plant's own sheet. */ onLook: () => void }) {
  const { t } = useSchoolLanguage();
  const [pictures, setPictures] = useState<string[] | null>(null);
  useEffect(() => {
    let live = true;
    void loadCharacterKit().then(kit => { if (live) setPictures(plantPictures(kit, 240, [from, to])); }).catch(() => { /* The words alone say it. */ });
    return () => { live = false; };
  }, [from, to]);
  const steps = to - from;
  return <SheetDialog centered title={t('Your plant has grown!', '화분이 자랐어요!')} onClose={onClose}>
    <div className={styles.empty} data-room-plant-grew={to}>
      <div className={styles.grew} role="img" aria-label={t('From stage ' + from + ' to stage ' + to, from + '단계에서 ' + to + '단계로')}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a picture drawn on this device, not a file */}
        <figure>{pictures?.[from] ? <img src={pictures[from]} alt="" width={120} height={120} /> : <i />}<figcaption>{from === 0 ? t('Start', '시작') : t('Stage ' + from, from + '단계')}</figcaption></figure>
        <ArrowRight size={26} aria-hidden />
        {/* eslint-disable-next-line @next/next/no-img-element -- a picture drawn on this device, not a file */}
        <figure data-now="">{pictures?.[to] ? <img src={pictures[to]} alt="" width={160} height={160} /> : <i />}<figcaption>{t('Stage ' + to, to + '단계')}</figcaption></figure>
      </div>
      <p><b>{steps === 1 ? t('It grew one stage with the lesson you attended.', '수업을 들어서 한 단계 자랐어요.') : t('It grew ' + steps + ' stages with the lessons you attended.', '수업을 들어서 ' + steps + '단계 자랐어요.')}</b></p>
      <p className={styles.note}>{t('Stage ' + to + ' of ' + PLANT_STAGES + '. It grows again with your next lesson.', PLANT_STAGES + '단계 중 ' + to + '단계 · 다음 수업을 들으면 또 자라요.')}</p>
      <div className={styles.grewFoot}><button type="button" className={hud.ghost} onClick={onClose}>{t('Close', '닫기')}</button>
        <button type="button" className={hud.primary} onClick={onLook} data-plant-look=""><Sprout size={15} aria-hidden />{t('See my plant', '내 화분 보기')}</button></div>
    </div>
  </SheetDialog>;
}
