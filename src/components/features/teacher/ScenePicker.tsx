'use client';

import { useEffect, useRef } from 'react';
import { Ban } from 'lucide-react';
import { useUiLanguage } from '@/lib/i18n/language';
import { CAMERA_SCENES, paintCameraScene, type CameraScene } from './camera-scenes';
import css from './ScenePicker.module.css';

function Swatch({ scene }: { scene: CameraScene }) {
  const sheet = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const pen = sheet.current?.getContext('2d'); if (pen) paintCameraScene(pen, scene, 160, 100); }, [scene]);
  return <canvas ref={sheet} width={160} height={100} aria-hidden />;
}

/** The pictures a person can stand in front of in a video: none (their own room), or one of the painted scenes. */
export function ScenePicker({ value, onPick, disabled, dark }: { value: string; onPick: (scene: string) => void; disabled?: boolean; /** On the call's dark bar. */ dark?: boolean }) {
  const { t } = useUiLanguage();
  return <span className={css.scenes} role="radiogroup" aria-label={t('Background', '배경')} data-scene-picker="" data-dark={dark ? '' : undefined}>
    <button type="button" role="radio" aria-checked={!value} disabled={disabled} onClick={() => onPick('')} data-scene="" title={t('No background picture', '배경 없음')}>
      <i><Ban size={20} aria-hidden /></i><span>{t('None', '없음')}</span></button>
    {CAMERA_SCENES.map(scene => <button key={scene.id} type="button" role="radio" aria-checked={value === scene.id} disabled={disabled} onClick={() => onPick(scene.id)} data-scene={scene.id} title={t(scene.en, scene.ko)}>
      <Swatch scene={scene.id} /><span>{t(scene.en, scene.ko)}</span></button>)}
  </span>;
}
