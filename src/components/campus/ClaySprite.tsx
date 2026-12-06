'use client';
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import { headingAt, isMovingMotion, plazaFacings, type AvatarLook, type Facing, type Motion } from '@/lib/campus/plaza-avatar';
import { CLAY_CAST, type ClayCharacter } from './clay-student-atlas';
import type { SpriteHandle, SpriteProps } from './PlazaAvatar';
import css from './PlazaAvatar.module.css';

/** The clay students, cut from painted sheets by scripts/build-clay-avatar.cjs. */
export function clayCharacter(look: AvatarLook): ClayCharacter {
  // Until students choose a character themselves, the earlier "Ken" base becomes the boy.
  return (look.model === 'ken' && CLAY_CAST.boy) || CLAY_CAST.girl;
}

export function clayFrame(who: ClayCharacter, facing: Facing, motion: Motion, elapsed: number, still = false): { frame: number; flip: boolean } {
  const beat = (ms: number, count: number) => Math.floor(Math.max(0, elapsed) / ms) % count;
  if (isMovingMotion(motion) && !still) return { frame: who.walk[facing].frame + beat(150, 4), flip: who.walk[facing].flip };
  if (facing !== 'front' && (motion === 'wave' || motion === 'bow' || motion === 'dance' || motion === 'sit')) {
    const stance = who.stand[facing];
    if (!who.actions || (motion === 'bow' && !still && (elapsed < 120 || elapsed > 1320))) return stance;
    const heading = plazaFacings.indexOf(facing);
    const column = Math.min(heading, 8 - heading) - 1;
    let first = who.actions[motion];
    if (!still && motion === 'wave' && beat(180, 2)) first = who.actions.waveOut;
    if (!still && motion === 'dance' && beat(270, 2)) first = who.actions.danceStep;
    return { frame: first + column, flip: heading > 4 };
  }
  if (motion === 'wave') return { frame: who.wave + (still ? 0 : beat(170, 4)), flip: false };
  if (motion === 'bow') return { frame: !still && elapsed < 160 ? who.front : who.bow, flip: false };
  if (motion === 'dance') {
    const step = still ? 0 : beat(280, 4);
    // Without a painted dance pose, the character cheers and waves in turn.
    return who.dance < 0 ? { frame: step % 2 ? who.happy : who.wave + 1, flip: step === 2 } : { frame: step % 2 ? who.happy : who.dance, flip: step === 2 };
  }
  if (motion === 'sit') return { frame: who.sit, flip: false };
  return who.stand[facing];
}

export const ClaySprite = forwardRef<SpriteHandle, SpriteProps>(function ClaySprite({ look, className, trackCrown }, ref) {
  const who = clayCharacter(look);
  const element = useRef<HTMLSpanElement>(null), art = useRef<HTMLElement>(null);
  const last = useRef(''), view = useRef<{ facing: Facing; motion: Motion; elapsed: number }>({ facing: 'front', motion: 'idle', elapsed: 0 });
  const paint = useRef(() => {});
  useImperativeHandle(ref, () => {
    const set = (facing: Facing, motion: Motion, elapsed: number) => { view.current = { facing, motion, elapsed }; paint.current(); };
    return { show: set, turn: (angle, motion, elapsed) => set(headingAt(angle), motion, elapsed) };
  }, []);
  useLayoutEffect(() => {
    const el = element.current!, image = art.current!, reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    paint.current = () => {
      const { facing, motion, elapsed } = view.current, { frame, flip } = clayFrame(who, facing, motion, elapsed, reduced.matches);
      const key = facing + ':' + motion + ':' + frame + (flip ? 'f' : '');
      if (key === last.current) return;
      last.current = key;
      image.style.backgroundPosition = (frame % who.cols) / (who.cols - 1) * 100 + '% ' + (who.rows > 1 ? Math.floor(frame / who.cols) / (who.rows - 1) * 100 : 0) + '%';
      image.style.transform = flip ? 'scaleX(-1)' : '';
      Object.assign(el.dataset, { composite: 'ready', direction: facing, motion, frame: String(frame) });
      if (trackCrown) el.parentElement?.style.setProperty('--crown-inset', who.tops[frame] * 100 - 2 + '%');
    };
    last.current = '';
    paint.current();
    return () => { paint.current = () => {}; };
  }, [trackCrown, who]);
  return <span ref={element} className={[css.sprite, className].filter(Boolean).join(' ')} data-avatar-sprite="" data-clay-student={who === CLAY_CAST.girl ? 'girl' : 'boy'}>
    <i ref={art} className={css.clay} aria-hidden="true" style={{ backgroundImage: 'url(' + who.image + ')', backgroundSize: who.cols * 100 + '% ' + who.rows * 100 + '%' }} />
  </span>;
});
