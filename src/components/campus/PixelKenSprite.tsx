'use client';
/* eslint-disable @next/next/no-img-element -- The static poster is the first pixel-art exposure. */
import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from 'react';
import {
  headingAt,
  picnicAssetRoot,
  picnicKenLook,
  type Facing,
  type Motion,
} from '@/lib/campus/plaza-avatar';
import {
  exposure,
  paintExposure,
  type PixelAtlas,
} from '../../../public/campus/avatars/ken-picnic/v3/renderer.mjs';
import type { SpriteHandle, SpriteProps } from './PlazaAvatar';
import { appearanceKey, facingAngle } from './plaza-costume';
import css from './PlazaAvatar.module.css';

const root = picnicAssetRoot('ken-picnic-v3');
const original = appearanceKey(picnicKenLook('ken-picnic-v3'));
let metadata: Promise<PixelAtlas> | undefined;
const images = new Map<string, Promise<HTMLImageElement>>();
function atlas() {
  return (metadata ??= fetch(root + '/animation.json')
    .then((response) => {
      if (!response.ok)
        throw new Error('Ken atlas metadata ' + response.status);
      return response.json() as Promise<PixelAtlas>;
    })
    .catch((error) => {
      metadata = undefined;
      throw error;
    }));
}
function texture(file: string) {
  let pending = images.get(file);
  if (!pending) {
    const image = new Image();
    image.src = root + '/' + file;
    pending = image
      .decode()
      .then(() => image)
      .catch((error) => {
        images.delete(file);
        throw error;
      });
    images.set(file, pending);
  }
  return pending;
}

export const PixelKenSprite = forwardRef<SpriteHandle, SpriteProps>(
  function PixelKenSprite({ look, className, trackCrown, animateIdle }, ref) {
    const element = useRef<HTMLSpanElement>(null),
      canvas = useRef<HTMLCanvasElement>(null);
    const view = useRef({
      direction: 'front-right' as Facing,
      motion: 'idle' as Motion,
      elapsed: 0,
      start: 0,
    });
    const waveFrom = useRef<Facing>('front-right');
    const paint = useRef<() => void>(() => {});
    const appearance = appearanceKey(look);
    const equipped = useRef(look);
    useLayoutEffect(() => {
      equipped.current = look;
    }, [look]);
    useImperativeHandle(ref, () => {
      function set(
        direction: Facing,
        motion: Motion,
        elapsed: number,
        map: boolean
      ) {
        const old = view.current;
        if (old.motion !== motion && motion === 'wave')
          waveFrom.current = old.direction;
        let facing = direction;
        if (
          map &&
          motion === 'wave' &&
          elapsed < 230 &&
          !window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ) {
          const target = facingAngle[direction];
          const delta =
            ((facingAngle[waveFrom.current] - target + 540) % 360) - 180;
          facing = headingAt(target + delta * (1 - Math.min(1, elapsed / 230)));
        }
        view.current = {
          direction: facing,
          motion,
          elapsed,
          start: old.motion === motion ? old.start : performance.now(),
        };
        paint.current();
      }
      return {
        show: (f, m, t) => set(f, m, t, true),
        turn: (a, m, t) => set(headingAt(a), m, t, false),
      };
    }, []);
    useLayoutEffect(() => {
      const el = element.current!,
        target = canvas.current!,
        ctx = target.getContext('2d');
      if (!ctx) return;
      const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
      const context = ctx;
      let active = true,
        timer: ReturnType<typeof setTimeout> | undefined,
        last = '',
        manifest: PixelAtlas,
        image: HTMLImageElement,
        options: number[] | undefined;
      const custom = appearance !== original;
      let canvasTop = 0;
      delete el.dataset.composite;
      function draw() {
        if (!active || !manifest || !image) return;
        clearTimeout(timer);
        const { direction, motion, elapsed, start } = view.current;
        const sheetMotion = motion === 'run' ? 'walk' : motion;
        const duration = manifest.durations[sheetMotion];
        const autonomous = motion === 'idle' || motion === 'sit';
        const time = autonomous
          ? animateIdle
            ? performance.now() - start
            : 0
          : elapsed;
        const index = preference.matches
          ? motion === 'wave'
            ? 3
            : motion === 'bow'
              ? 2
              : 0
          : exposure(duration, sheetMotion, time);
        const key = direction + '/' + motion + '/' + index;
        if (last !== key) {
          const frame = manifest.frames[direction][sheetMotion][index];
          const crown = paintExposure(context, image, manifest, frame, options);
          if (trackCrown)
            el.parentElement?.style.setProperty(
              '--crown-inset',
              canvasTop + (97 * crown) / manifest.cell[1] + '%'
            );
          Object.assign(el.dataset, {
            composite: 'ready',
            direction,
            angle: String(facingAngle[direction]),
            motion,
            frame: String(index),
            blink:
              motion === 'idle' && index >= 2
                ? index === 3
                  ? 'closed'
                  : 'half'
                : 'open',
            atlas: custom ? manifest.partsAtlas : manifest.atlas,
          });
          last = key;
        }
        if (
          autonomous &&
          animateIdle &&
          !preference.matches &&
          !document.hidden
        ) {
          const length = duration.reduce((a, b) => a + b, 0);
          const until =
            duration.slice(0, index + 1).reduce((a, b) => a + b, 0) -
            (time % length);
          timer = setTimeout(draw, Math.max(1, Math.ceil(until)));
        }
      }
      async function load() {
        try {
          const data = await atlas();
          const bitmap = await texture(custom ? data.partsAtlas : data.atlas);
          if (!active) return;
          manifest = data;
          image = bitmap;
          const saved = equipped.current;
          if (custom)
            options = data.slots.map((slot) =>
              data.options[slot].indexOf(
                slot === 'hair'
                  ? saved.hair + '/' + saved.hairColor
                  : saved[slot]
              )
            );
          el.style.setProperty(
            '--ken-pivot-x',
            (-100 * data.pivot[0]) / data.cell[0] + '%'
          );
          // Keep the registered sole at the same ground inset as the owned 3D release.
          const bottom = 2 / 3 - 97 * (1 - data.pivot[1] / data.cell[1]);
          canvasTop = 100 - 97 - bottom;
          el.style.setProperty('--ken-bottom', bottom + '%');
          draw();
        } catch {
          if (active) timer = setTimeout(load, 3000);
        }
      }
      paint.current = draw;
      if (!view.current.start) view.current.start = performance.now();
      void load();
      document.addEventListener('visibilitychange', draw);
      preference.addEventListener('change', draw);
      return () => {
        active = false;
        clearTimeout(timer);
        paint.current = () => {};
        document.removeEventListener('visibilitychange', draw);
        preference.removeEventListener('change', draw);
      };
    }, [appearance, trackCrown, animateIdle]);
    return (
      <span
        ref={element}
        className={[css.sprite, className].filter(Boolean).join(' ')}
        data-avatar-sprite=""
        data-pixel-ken=""
        data-avatar-top={look.top}
        data-avatar-hat={look.hat}
        data-avatar-look={appearance}
      >
        {appearance === original && (
          <img src={root + '/reference.png'} alt="" draggable={false} />
        )}
        <canvas ref={canvas} width={128} height={128} aria-hidden="true" />
      </span>
    );
  }
);
