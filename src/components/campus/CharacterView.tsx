'use client';
/* eslint-disable @next/next/no-img-element -- The portrait is a picture drawn in the browser, not a file to optimise. */
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import type { CharacterLook } from '@/lib/campus/character-look';
import { characterPicture, createCharacterStage, liveCharacter, loadCharacterKit, type LiveCharacter, type PortraitView, type CharacterStage as Stage } from '@/lib/campus/character-stage';
import { headingAt, type Facing, type Motion } from '@/lib/campus/plaza-avatar';
import type { SpriteHandle } from './PlazaAvatar';
import css from './CharacterView.module.css';

/** A still picture of a student's character. Cheap enough to use in lists. While a changed look is being drawn, the previous picture stays. */
export function CharacterPortrait({ look, view = 'bust', className }: { look: CharacterLook; view?: PortraitView; className?: string }) {
  const [picture, setPicture] = useState<string>(), id = view + JSON.stringify(look);
  useEffect(() => {
    const stop = new AbortController();
    characterPicture(look, view, stop.signal).then(src => { if (!stop.signal.aborted) setPicture(src); }).catch(() => {});
    return () => stop.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `id` stands for the look and the view.
  }, [id]);
  return <span className={[css.portrait, className].filter(Boolean).join(' ')} data-character-portrait={view}>
    {picture && <img src={picture} alt="" draggable={false} />}
  </span>;
}

/** The living character: it breathes, blinks, looks around and can be turned by dragging. */
export function CharacterStage({ look, motion = 'idle', previewYaw, className }: { look: CharacterLook; motion?: string; previewYaw?: number; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), pose = useRef(motion), id = JSON.stringify(look);
  const turn = useRef(0), stage = useRef<Stage>(), actor = useRef<ReturnType<Stage['show']>>(), wanted = useRef(look);
  useEffect(() => { pose.current = motion; }, [motion]);
  useEffect(() => {
    if (previewYaw === undefined) return;
    const previous = turn.current;
    turn.current = previewYaw;
    return () => { turn.current = previous; };
  }, [previewYaw]);
  useEffect(() => {
    const target = canvas.current!;
    let frame = 0, stopped = false, observer: ResizeObserver | undefined;
    void loadCharacterKit().then(kit => {
      if (stopped) return;
      const made = stage.current = createCharacterStage(kit, target, true);
      actor.current = made.show(wanted.current, 'full');
      const fit = () => made.resize(target.clientWidth, target.clientHeight);
      observer = new ResizeObserver(fit); observer.observe(target); fit();
      target.dataset.ready = '';
      const started = performance.now(), still = window.matchMedia('(prefers-reduced-motion: reduce)');
      const draw = (now: number) => {
        if (stopped) return;
        if (!document.hidden && actor.current) {
          actor.current.rotation.y = turn.current;
          // With reduced motion the character holds its pose instead of moving.
          actor.current.userData.pose(pose.current, still.matches ? .5 : (now - started) / 1000);
          made.render();
        }
        frame = requestAnimationFrame(draw);
      };
      frame = requestAnimationFrame(draw);
    });
    return () => { stopped = true; cancelAnimationFrame(frame); observer?.disconnect(); stage.current?.dispose(); stage.current = undefined; actor.current = undefined; delete target.dataset.ready; };
  }, []);
  useEffect(() => {
    wanted.current = look;
    if (stage.current) actor.current = stage.current.show(look, 'full');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `id` stands for the look.
  }, [id]);
  const drag = useRef<{ x: number; from: number }>();
  return <canvas ref={canvas} className={[css.stage, className].filter(Boolean).join(' ')} data-character-stage="" aria-hidden="true"
    onPointerDown={event => { drag.current = { x: event.clientX, from: turn.current }; event.currentTarget.setPointerCapture(event.pointerId); }}
    onPointerMove={event => { if (drag.current) turn.current = drag.current.from + (event.clientX - drag.current.x) / 90; }}
    onPointerUp={() => { drag.current = undefined; }} onPointerCancel={() => { drag.current = undefined; }} />;
}

/** The character on the campus maps: the same living 3D figure as in the maker, turning and moving smoothly. */
export const CharacterSprite = forwardRef<SpriteHandle, { look: CharacterLook; className?: string; trackCrown?: boolean; /** The player's own figure: always drawn first. */ lead?: boolean }>(function CharacterSprite({ look, className, trackCrown, lead }, ref) {
  const element = useRef<HTMLSpanElement>(null), canvas = useRef<HTMLCanvasElement>(null), id = JSON.stringify(look);
  const actor = useRef<LiveCharacter>(), state = useRef<{ facing: Facing; motion: Motion }>({ facing: 'front', motion: 'idle' });
  useImperativeHandle(ref, () => {
    const set = (facing: Facing, motion: Motion) => {
      const el = element.current;
      if (el && (state.current.facing !== facing || state.current.motion !== motion)) { el.dataset.direction = facing; el.dataset.motion = motion; }
      state.current = { facing, motion }; actor.current?.set(facing, motion);
    };
    return { show: set, turn: (angle, motion) => set(headingAt(angle), motion) };
  }, []);
  useLayoutEffect(() => {
    const el = element.current!;
    const made = actor.current = liveCharacter(look, canvas.current!, crown => {
      el.dataset.composite = 'ready';
      // The canvas is taller than the figure; the name tag sits on the head, not on the empty space above it.
      if (trackCrown) el.parentElement?.style.setProperty('--crown-inset', (crown * 100 - 2).toFixed(1) + '%');
    }, lead);
    made.set(state.current.facing, state.current.motion);
    return () => { made.dispose(); actor.current = undefined; delete el.dataset.composite; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `id` stands for the look.
  }, [id, trackCrown, lead]);
  return <span ref={element} className={[css.sprite, className].filter(Boolean).join(' ')} data-avatar-sprite="" data-character-sprite={look.body}>
    <canvas ref={canvas} aria-hidden="true" />
  </span>;
});
