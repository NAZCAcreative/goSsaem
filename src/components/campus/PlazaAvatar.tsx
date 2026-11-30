'use client';

/* eslint-disable @next/next/no-img-element -- All character art is pre-sized, same-origin game texture data. */
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { avatarChoices, modelLook, type AvatarLook, type Facing, type Motion } from '@/lib/campus/plaza-avatar';
import { composeStudent, type SpriteFrame } from './plaza-costume';
import { studentTexture } from './plaza-controller';
import css from './PlazaAvatar.module.css';

export type SpriteHandle = { show: (facing: Facing, motion: Motion, elapsed: number) => void };

function animationFrame(facing: Facing, motion: Motion, elapsed: number): SpriteFrame {
  if (motion === 'sit') return 'sit';
  if (motion === 'wave') return 'wave';
  if (motion === 'dance') return Math.floor(elapsed / 260) % 2 ? 'walk-front' : 'wave';
  if (motion === 'bow') return 'left';
  const view = facing === 'right' ? 'left' : facing;
  return motion === 'walk' && Math.floor(elapsed / 155) % 2 ? `walk-${view}` : view;
}

function bowFrame(context: CanvasRenderingContext2D, image: HTMLCanvasElement, depth: number) {
  // Keep the feet planted. The upper body arcs toward the nose around a world-space hip joint.
  const hip = 197, overlap = 7;
  context.drawImage(image, 0, hip - overlap, 224, 280 - hip + overlap, 0, hip - overlap, 224, 280 - hip + overlap);
  context.save();
  context.translate(112, hip);
  context.rotate(-depth * Math.PI / 180);
  context.drawImage(image, 0, 0, 224, hip + 3, -112, -hip, 224, hip + 3);
  context.restore();
}

export const AvatarSprite = forwardRef<SpriteHandle, { look: AvatarLook; className?: string }>(function AvatarSprite({ look, className }, ref) {
  const outer = useRef<HTMLSpanElement>(null);
  const backup = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const painter = useRef<SpriteHandle['show']>(() => {});
  const last = useRef<{ facing: Facing; motion: Motion; elapsed: number }>({ facing: 'front', motion: 'idle', elapsed: 0 });
  const { model, hair, hairColor, skin, top, bottom, shoes, accessory } = look;
  useImperativeHandle(ref, () => ({ show: (facing, motion, elapsed) => painter.current(facing, motion, elapsed) }), []);
  useLayoutEffect(() => {
    const appearance = { model, hair, hairColor, skin, top, bottom, shoes, accessory };
    const element = outer.current!, original = backup.current!, buffer = canvas.current!;
    const context = buffer.getContext('2d');
    let currentFrame: SpriteFrame | undefined, bend = -1, active = true;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const base = modelLook(model);
    const custom = hair !== base.hair || hairColor !== base.hairColor || skin !== base.skin ||
      bottom !== base.bottom || shoes !== base.shoes || accessory !== base.accessory || top === 'mint';
    function show(facing: Facing, motion: Motion, elapsed: number) {
      last.current = { facing, motion, elapsed };
      const frame = animationFrame(facing, motion, elapsed);
      const phase = Math.max(0, Math.min(1, elapsed / 420, (1450 - elapsed) / 470));
      const nextBend = motion === 'bow' ? Math.round(18 * (reducedMotion ? 1 : phase * phase * (3 - 2 * phase))) : -1;
      element.dataset.motion = motion;
      element.style.scale = motion !== 'sit' && (facing === 'right' || (motion === 'dance' && Math.floor(elapsed / 520) % 2)) ? '-1 1' : '1 1';
      if (frame === currentFrame && nextBend === bend) return;
      currentFrame = frame; bend = nextBend;
      const src = studentTexture(appearance, frame);
      if (original.getAttribute('src') !== src) original.setAttribute('src', src);
      if ((!custom && motion !== 'bow') || !context) { element.dataset.composite = 'base'; return; }
      void composeStudent(appearance, frame).then(image => {
        if (!active || currentFrame !== frame || bend !== nextBend) return;
        context.clearRect(0, 0, 224, 280);
        if (nextBend > 0) bowFrame(context, image, nextBend);
        else context.drawImage(image, 0, 0);
        element.dataset.composite = 'ready';
      }).catch(() => { if (active && frame === currentFrame) element.dataset.composite = 'base'; });
    }
    painter.current = show;
    show(last.current.facing, last.current.motion, last.current.elapsed);
    return () => { active = false; };
  }, [model, hair, hairColor, skin, bottom, shoes, accessory, top]);

  return <span ref={outer} className={css.sprite + (className ? ' ' + className : '')} data-avatar-sprite="">
    <img ref={backup} src={studentTexture(look)} alt="" draggable={false} />
    <canvas ref={canvas} width={224} height={280} aria-hidden="true" />
  </span>;
});

export function AvatarPortrait({ look }: { look: AvatarLook }) {
  return <span className={css.portrait}><AvatarSprite look={look} /></span>;
}

const labels = {
  model: { title: '기본 아바타', en: 'Base', hana: 'Hana', ken: 'Ken' },
  skin: { title: '피부톤', en: 'Skin', peach: '복숭앗빛', honey: '허니', umber: '엄버' },
  hair: { title: '헤어스타일', en: 'Hair', signature: '기본 헤어', tied: '묶은 머리' },
  hairColor: { title: '머리 색', en: 'Hair color', original: '원래 색', chestnut: '밤색', auburn: '적갈색', ink: '흑갈색' },
  top: { title: '상의', en: 'Top', spring: '기본 착장', mint: '민트 니트', jacket: '갈색 재킷' },
  bottom: { title: '하의', en: 'Bottom', skirt: '주름치마', shorts: '반바지' },
  shoes: { title: '신발', en: 'Shoes', loafers: '갈색 구두', sneakers: '스니커즈' },
  accessory: { title: '액세서리', en: 'Accessory', none: '없음', glasses: '동그란 안경', blossom: '벚꽃 핀' },
} as const;
const swatches: Record<string, string> = { peach: '#edb991', honey: '#cb936c', umber: '#87563d', chestnut: '#634537', auburn: '#a85a45', ink: '#38312f', mint: '#86a88a', jacket: '#885535' };

export function AvatarEditor({ draft, onChange }: { draft: AvatarLook; onChange: (look: AvatarLook) => void }) {
  const [view, setView] = useState<Facing>('front');
  const ref = useRef<SpriteHandle>(null);
  useEffect(() => { ref.current?.show(view, 'idle', 0); }, [view, draft]);
  return <div className={css.editor}>
    <div className={css.turntable} data-avatar-preview="">
      <AvatarSprite ref={ref} look={draft} />
      <div className={css.views}>{(['front', 'left', 'back'] as const).map((direction, index) =>
        <button key={direction} type="button" aria-pressed={view === direction} onClick={() => setView(direction)}>{['앞', '옆', '뒤'][index]}</button>)}</div>
    </div>
    <div className={css.parts}>{(Object.keys(avatarChoices) as (keyof AvatarLook)[]).map(part =>
      <fieldset key={part} data-avatar-part={part}><legend>{labels[part].title} <small>{labels[part].en}</small></legend>
        <div>{avatarChoices[part].map(value => <button key={value} type="button" data-avatar-value={value} aria-pressed={draft[part] === value}
          onClick={() => onChange({ ...draft, [part]: value })}>
          {swatches[value] && <i style={{ background: swatches[value] }} />}{(labels[part] as Record<string, string>)[value]}
        </button>)}</div>
      </fieldset>)}</div>
  </div>;
}
