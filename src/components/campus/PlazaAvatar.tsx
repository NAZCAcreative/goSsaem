'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

/* eslint-disable @next/next/no-img-element -- The small static posters also work before canvas is available. */
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from 'react';
import type { AvatarLook, Facing, Motion } from '@/lib/campus/plaza-avatar';
import { isPicnicKen, picnicAssetRoot, picnicKenLook } from '@/lib/campus/plaza-avatar';
import { appearanceKey, facingAngle, poseFrame, studentFrame, wrapAngle } from './plaza-costume';
import css from './PlazaAvatar.module.css';
import { PixelKenSprite } from './PixelKenSprite';
import { ClaySprite } from './ClaySprite';

/** On the campus maps everyone is the clay student for now; the wardrobe still dresses the earlier avatar. */
export const CampusSprite = ClaySprite;

export type SpriteHandle = {
  show: (facing: Facing, motion: Motion, elapsed: number) => void;
  turn: (angle: number, motion: Motion, elapsed: number) => void;
};
export type SpriteProps = { look: AvatarLook; className?: string; resolution?: number; trackCrown?: boolean; animateIdle?: boolean };
type View = { angle: number; motion: Motion; elapsed: number; map?: boolean };

export const AvatarSprite = forwardRef<SpriteHandle, SpriteProps>(function AvatarSprite(props, ref) {
  return props.look.model === 'ken-picnic-v3' ? <PixelKenSprite ref={ref} {...props}/> : <LegacySprite ref={ref} {...props}/>;
});

const LegacySprite = forwardRef<SpriteHandle, SpriteProps>(function LegacySprite(
  { look, className, resolution = 224, trackCrown, animateIdle = false },
  ref
) {
  const outer = useRef<HTMLSpanElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ angle: 0, motion: 'idle', elapsed: 0 });
  const drawn = useRef('');
  const blink = useRef(0),
    lastAngle = useRef(0),
    waveFrom = useRef(0);
  const paint = useRef<(next: View) => void>(() => {});
  const poster = isPicnicKen(look.model)
    ? appearanceKey(look) === appearanceKey(picnicKenLook(look.model)) && picnicAssetRoot(look.model) + '/portrait.webp'
    : '/campus/plaza/students/' + look.model + '-3d.webp';
  useImperativeHandle(
    ref,
    () => ({
      show: (facing, motion, elapsed) => {
        const angle = motion === 'wave' && !isPicnicKen(look.model) ? (facing === 'left' ? -15 : facing === 'right' ? 15 : 0) : facingAngle[facing];
        paint.current({ angle, motion, elapsed, map: true });
      },
      turn: (angle, motion, elapsed) => paint.current({ angle, motion, elapsed }),
    }),
    [look.model]
  );
  useLayoutEffect(() => {
    const element = outer.current!, target = canvas.current!;
    const context = target.getContext('2d');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const appearance = appearanceKey(look);
    let width = resolution;
    let lastStep: number | undefined;
    function draw(next: View) {
      let yaw = next.angle;
      let turnDirection: number | undefined;
      if (next.map && next.motion === 'wave' && !reduced.matches) {
        if (view.current.motion !== 'wave') waveFrom.current = lastAngle.current;
        const turnTime = isPicnicKen(look.model) ? Math.max(0, next.elapsed-130) : next.elapsed;
        const remaining = Math.max(0, 1 - turnTime / 300);
        const turnDelta = wrapAngle(waveFrom.current - next.angle + 180) - 180;
        yaw += turnDelta * remaining * remaining;
        if (look.model === 'ken-picnic-v2') turnDirection = -Math.sign(turnDelta);
      }
      view.current = next;
      if (!context) return;
      const sheetMotion = next.motion === 'run' ? 'walk' : next.motion;
      const angle = wrapAngle(Math.round(yaw / 3) * 3),
        frame =
          next.motion === 'idle' && !reduced.matches ? blink.current : poseFrame(sheetMotion, next.elapsed, reduced.matches, look.model);
      lastAngle.current = angle;
      if (next.map && look.model === 'ken-picnic-v2' && sheetMotion === 'walk') {
        lastStep = frame % 6 === 0 ? undefined : frame / 12;
      } else if (!next.map || (next.motion !== 'idle' && next.motion !== 'wave')) {
        lastStep = undefined;
      }
      // A released movement key can interrupt any step. Keep each shoe's
      // fore/aft position as the lifted foot returns to the lawn.
      const plantedPhase = next.motion === 'idle' || next.motion === 'wave' ? lastStep : undefined;
      const key = [appearance, angle, next.motion, frame, width, plantedPhase, turnDirection].join(':');
      if (drawn.current === key) return;
      const source = studentFrame(look, angle, sheetMotion, frame, width, plantedPhase, turnDirection);
      if (!source) return;
      context.clearRect(0, 0, source.canvas.width, source.canvas.height);
      context.drawImage(source.canvas, 0, 0);
      if (trackCrown) element.parentElement?.style.setProperty('--crown-inset', source.crownInset * 100 + '%');
      element.dataset.composite = 'ready';
      element.dataset.angle = String(angle);
      element.dataset.motion = next.motion;
      element.dataset.blink =
        next.motion === 'idle' && frame === 2 ? 'closed' : next.motion === 'idle' && frame === 1 ? 'half' : 'open';
      drawn.current = key;
    }
    function resize() {
      // The fitting-room detail view is enlarged again on a Retina display.
      // Keep a bounded backing store at least as sharp as the existing plaza buffer.
      const deviceWidth = element.getBoundingClientRect().width * Math.min(window.devicePixelRatio || 1, 3);
      width = look.model === 'ken-picnic-v2' ? Math.max(resolution, Math.min(896, Math.ceil(deviceWidth / 32) * 32)) : resolution;
      if (target.width !== width || target.height !== Math.round(width * 1.25)) {
        target.width = width;
        target.height = Math.round(width * 1.25);
        drawn.current = '';
      }
      if (context && look.model === 'ken-picnic-v2') context.imageSmoothingQuality = 'high';
      draw(view.current);
    }
    paint.current = draw;
    resize();
    const observer = look.model === 'ken-picnic-v2' ? new ResizeObserver(resize) : undefined;
    observer?.observe(element);
    return () => {
      observer?.disconnect();
      paint.current = () => {};
    };
  }, [look, resolution, trackCrown]);
  useLayoutEffect(() => {
    if (!animateIdle) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: ReturnType<typeof setTimeout>;
    const eyelids = [0, 1, 2, 1],
      duration = [4350, 55, 95, 55];
    function step(index: number) {
      blink.current = eyelids[index];
      if (view.current.motion === 'idle') paint.current(view.current);
      if (!document.hidden && !preference.matches) timer = setTimeout(() => step((index + 1) % 4), duration[index]);
    }
    function resume() {
      clearTimeout(timer);
      step(0);
    }
    resume();
    document.addEventListener('visibilitychange', resume);
    preference.addEventListener('change', resume);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', resume);
      preference.removeEventListener('change', resume);
    };
  }, [animateIdle]);
  return (
    <UiCopy><span
      ref={outer}
      className={[css.sprite, className].filter(Boolean).join(' ')}
      data-avatar-sprite=""
      data-avatar-top={look.top}
      data-avatar-hat={look.hat}
      data-avatar-look={appearanceKey(look)}>
      {poster && <img src={poster} alt="" draggable={false} />}
      <canvas ref={canvas} width={resolution} height={Math.round(resolution * 1.25)} aria-hidden="true" />
    </span></UiCopy>
  );
});

export function AvatarPortrait({ look }: { look: AvatarLook }) {
  return (
    <span className={css.portrait} data-avatar-portrait="">
      <CampusSprite look={look} />
    </span>
  );
}
