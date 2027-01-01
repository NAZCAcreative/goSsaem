'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useCallback, useEffect, useRef, useState, type MutableRefObject, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Map as MapIcon } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import type { SceneMap } from '@/lib/campus/scene-map';
import type { WorldPlaceId } from '@/lib/campus/world-map';
import type { PlazaController } from './plaza-controller';
import { CampusWorldMap } from './CampusWorldMap';
import styles from './CampusWorld.module.css';

/**
 * The whole map in the corner: you (gold), other people (green), doors (white diamonds)
 * and a frame for what the screen shows. Click or drag on it to walk there.
 * Positions are read from the stage a few times a second, so it needs no data of its own.
 * The button under it (or the M key) unfolds the map of the whole campus.
 */
export function CampusMinimap<Id extends string>({ map, controller, lockedDoors, raised, left, title, here, guest, full, onEnrol }: {
  map: SceneMap<Id>; controller: MutableRefObject<PlazaController | null>; lockedDoors?: readonly Id[]; raised?: boolean; title: string;
  /** Sit in the bottom-left corner, for a map whose door is in the bottom-right. */
  left?: boolean;
  here: WorldPlaceId; guest?: boolean; full?: boolean; onEnrol?: () => void;
}) {
  const { t } = useSchoolLanguage();
  const view = useRef<HTMLDivElement>(null), people = useRef<HTMLDivElement>(null), frame = useRef<HTMLElement>(null), count = useRef<HTMLSpanElement>(null);
  // The campus map covers the whole scene, so it is drawn on the scene's root, not inside this corner box.
  const [scene, setScene] = useState<Element | null>(null);
  const [world, setWorld] = useState(false);
  const closeWorld = useCallback(() => setWorld(false), []);
  useEffect(() => {
    setScene(view.current!.closest('[data-campus-plaza]'));
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if ((event.key ?? '').toLowerCase() !== 'm' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      if (target?.closest('input, textarea, select, [contenteditable], [role=dialog]')) return;
      setWorld(open => !open);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    const root = view.current!.closest('[data-campus-plaza]') ?? document;
    const percentX = (x: number) => (x / map.world.width * 100).toFixed(2) + '%';
    const percentY = (y: number) => (y / map.world.height * 100).toFixed(2) + '%';
    function draw() {
      const layer = people.current, world = root.querySelector<HTMLElement>('[data-plaza-world]');
      if (!layer || !world) return;
      const actors = root.querySelectorAll<HTMLElement>('[data-plaza-player], [data-plaza-peer]');
      while (layer.childElementCount < actors.length) layer.appendChild(document.createElement('i')).className = styles.dot;
      while (layer.childElementCount > actors.length) layer.lastElementChild!.remove();
      actors.forEach((actor, index) => {
        const dot = layer.children[index] as HTMLElement;
        dot.style.left = percentX(Number(actor.dataset.x));
        dot.style.top = percentY(Number(actor.dataset.y));
        dot.toggleAttribute('data-self', actor.hasAttribute('data-plaza-player'));
      });
      if (count.current) count.current.textContent = String(actors.length);
      const stage = world.parentElement!, box = frame.current;
      if (box && world.style.transform) {
        const camera = new DOMMatrixReadOnly(world.style.transform);
        box.style.left = percentX(-camera.e / camera.a);
        box.style.top = percentY(-camera.f / camera.a);
        box.style.width = percentX(Math.min(map.world.width, stage.clientWidth / camera.a));
        box.style.height = percentY(Math.min(map.world.height, stage.clientHeight / camera.a));
      }
    }
    draw();
    const timer = window.setInterval(draw, 120);
    return () => window.clearInterval(timer);
  }, [map]);

  function walk(event: PointerEvent<HTMLDivElement>) {
    if (event.type === 'pointermove' && !(event.buttons & 1)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    controller.current?.walkTo({ x: (event.clientX - rect.left) / rect.width * map.world.width, y: (event.clientY - rect.top) / rect.height * map.world.height });
  }

  return <UiCopy><aside className={styles.minimap} data-raised={raised || undefined} data-left={left || undefined} data-campus-minimap={map.id} aria-label={t('Minimap', '미니맵')}>
    <div className={styles.minimapTitle}>{title}<span><span ref={count}>1</span> {t('here', '명')}</span></div>
    <div ref={view} className={styles.minimapView} role="button" tabIndex={-1} aria-label={t('Click the minimap to walk there', '미니맵을 눌러 그곳으로 이동')}
      style={{ aspectRatio: map.world.width + ' / ' + map.world.height, backgroundImage: 'url(' + map.image + ')' }}
      onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); walk(event); }} onPointerMove={walk}>
      {Object.values<SceneMap<Id>['entrances'][Id]>(map.entrances).map(door => <i key={door.id} className={styles.dot} data-door="" data-locked={lockedDoors?.includes(door.id) || undefined}
        style={{ left: door.x / map.world.width * 100 + '%', top: door.y / map.world.height * 100 + '%' }} />)}
      <div ref={people} />
      <i ref={frame} className={styles.frame} />
    </div>
    <button type="button" className={styles.worldButton} onClick={() => setWorld(true)} data-open-world="" aria-keyshortcuts="M"><MapIcon size={13} aria-hidden />{t('Campus map', '전체 지도')}<kbd>M</kbd></button>
    {world && scene && createPortal(<CampusWorldMap here={here} guest={guest} full={full} onEnrol={onEnrol} onClose={closeWorld} />, scene)}
  </aside></UiCopy>;
}
