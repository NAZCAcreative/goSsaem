'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Armchair, Check, Hand, Music2, Rotate3D, Shuffle, Undo2, UserRound } from 'lucide-react';
import { avatarChoices, avatarTone, defaultLook, isPicnicKen, modelLook, picnicKenLook, type AvatarLook, type Motion } from '@/lib/campus/plaza-avatar';
import { AvatarSprite, type SpriteHandle } from './PlazaAvatar';
import { appearanceKey, wrapAngle } from './plaza-costume';
import css from './PlazaAvatar.module.css';

type Part = keyof AvatarLook;
type AllowedParts = Partial<Record<Part, readonly string[]>>;
function available(part: Part, allowed?: AllowedParts): readonly string[] {
  return avatarChoices[part].filter(value => allowed?.[part] ? allowed[part]!.includes(value) : !isPicnicKen(value));
}
function canWear(look: AvatarLook, allowed?: AllowedParts) {
  return (Object.keys(avatarChoices) as Part[]).every(part => available(part,allowed).includes(look[part]));
}
const titles: Record<Part, string> = {
  model: '기본 아바타',
  skin: '피부톤',
  face: '표정',
  hair: '헤어스타일',
  hairColor: '머리 색',
  top: '상의',
  bottom: '하의',
  shoes: '신발',
  hat: '모자',
  accessory: '액세서리',
};
const names: { [K in Part]: Record<AvatarLook[K], string> } = {
  model: { hana: '하나', ken: '켄', miso: '고양이 미소', bomi: '토끼 보미', 'ken-picnic-v1': '켄 · 봄날의 소풍', 'ken-picnic-v2': '켄 · 봄날의 소풍', 'ken-picnic-v3': '켄 · 봄날의 소풍' },
  skin: { peach: '복숭앗빛', honey: '허니', umber: '엄버', mocha: '모카' },
  face: { bright: '초롱초롱', merry: '방긋 웃음', curious: '호기심', dreamy: '나른한 눈' },
  hair: { curtains: '물결 앞머리', signature: '기본 헤어', tied: '양갈래 번', curls: '곱슬머리', braids: '땋은 머리' },
  hairColor: { original: '원래 색', chestnut: '밤색', auburn: '적갈색', ink: '흑갈색', rose: '로즈', lavender: '라벤더' },
  top: {
    varsity: '하늘색 바시티',
    spring: '기본 착장',
    mint: '민트 니트',
    jacket: '갈색 재킷',
    sailor: '세일러 셔츠',
    daisy: '데이지 가디건',
  },
  bottom: { cocoa: '코코아 반바지', skirt: '주름치마', shorts: '반바지', denim: '청바지' },
  shoes: { loafers: '갈색 구두', sneakers: '스니커즈', boots: '앵클부츠' },
  hat: { none: '모자 벗기', olive: '매듭 베레모', beret: '새싹 베레모', bear: '곰돌이 모자', bunny: '토끼 모자' },
  accessory: {
    none: '없음',
    bookbag: '캐러멜 크로스백',
    glasses: '동그란 안경',
    blossom: '벚꽃 핀',
    satchel: '산책 가방',
    scarf: '코랄 머플러',
  },
};
const groups = [
  { label: '코디', parts: ['model'] },
  { label: '얼굴·헤어', parts: ['face', 'skin', 'hair', 'hairColor'] },
  { label: '의상', parts: ['top', 'bottom', 'shoes'] },
  { label: '소품', parts: ['hat', 'accessory'] },
] as const;
const outfitParts = ['top', 'bottom', 'shoes', 'hat', 'accessory'] as const;
type Outfit = Pick<AvatarLook, (typeof outfitParts)[number]>;
const presets: { name: string; colour: string; items: Outfit | AvatarLook }[] = [
  { name: '봄 캠퍼스 학생', colour: '#e6e7ce', items: defaultLook() },
  {
    name: '봄날의 소풍',
    colour: '#e2ead0',
    items: { top: 'daisy', bottom: 'skirt', shoes: 'loafers', hat: 'beret', accessory: 'satchel' },
  },
  {
    name: '바닷가 산책',
    colour: '#dcebee',
    items: { top: 'sailor', bottom: 'shorts', shoes: 'sneakers', hat: 'none', accessory: 'blossom' },
  },
  {
    name: '딸기 토끼',
    colour: '#f4dfda',
    items: { top: 'spring', bottom: 'skirt', shoes: 'sneakers', hat: 'bunny', accessory: 'scarf' },
  },
  {
    name: '숲속 책방',
    colour: '#efe2cb',
    items: { top: 'mint', bottom: 'denim', shoes: 'boots', hat: 'bear', accessory: 'glasses' },
  },
];
const poses = [
  ['idle', '서기', UserRound],
  ['wave', '손 흔들기', Hand],
  ['dance', '춤', Music2],
  ['sit', '앉기', Armchair],
] as const;

// A touch browser can suppress the first click after a drag. These controls always
// select an absolute view, so a touch release and a native click select the same value.
function previewSelection(select: () => void) {
  return {
    onClick: select,
    onPointerUp(event: PointerEvent<HTMLButtonElement>) {
      if (event.pointerType === 'touch' && event.isPrimary &&
          event.currentTarget.contains(document.elementFromPoint(event.clientX, event.clientY))) select();
    },
  };
}

export function Turntable({ look, productDetail = false }: { look: AvatarLook; productDetail?: boolean }) {
  const [angle, setAngle] = useState(0),
    [motion, setMotion] = useState<Motion>('idle');
  const [detail, setDetail] = useState<'full' | 'face' | 'outfit' | 'plaza'>('full');
  const [take, setTake] = useState(0);
  const preview = useRef<HTMLDivElement>(null);
  const sprite = useRef<SpriteHandle>(null);
  const drag = useRef<{ id: number; x: number; angle: number } | null>(null);
  const yaw = useRef(0);
  useLayoutEffect(() => {
    if (detail !== 'plaza') return;
    const stage = document.querySelector<HTMLElement>('[data-plaza-stage]');
    const size = () => {
      // Standalone product pages use the measured default desktop camera, or
      // the mobile camera's minimum scale. In the plaza use its actual viewport.
      const scale = stage ? Math.max(stage.clientWidth/1536,stage.clientHeight/1024,stage.clientWidth<600 ? .88 : 0)
        : innerWidth<600 ? Math.max(.88,(innerHeight-140)/1024) : .639648;
      preview.current?.style.setProperty('--plaza-sprite-width',134*scale+'px');
    };
    size();
    window.addEventListener('resize',size);
    return () => window.removeEventListener('resize',size);
  },[detail]);
  useLayoutEffect(() => {
    yaw.current = angle;
    sprite.current?.turn(angle, motion, 0);
  }, [angle, motion]);
  useEffect(() => {
    if (motion === 'idle' || motion === 'sit') return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const start = performance.now();
    let raf = 0;
    function tick(now: number) {
      const elapsed = now - start;
      sprite.current?.turn(yaw.current, motion, elapsed);
      if (isPicnicKen(look.model) && motion === 'wave' && elapsed >= 1700) { setMotion('idle'); return; }
      if (!preference.matches) raf = requestAnimationFrame(tick);
    }
    function resume() {
      cancelAnimationFrame(raf);
      tick(performance.now());
    }
    resume();
    preference.addEventListener('change', resume);
    return () => {
      cancelAnimationFrame(raf);
      preference.removeEventListener('change', resume);
    };
  }, [motion,take,look.model]);
  const rotate = (value: number) => setAngle(wrapAngle(Math.round(value / 3) * 3));
  return (
    <UiCopy><div ref={preview} className={css.preview} data-avatar-preview="" data-product-detail={productDetail || undefined}>
      <div className={css.studio} data-detail={detail}>
        <div className={css.previewName}>
          <span aria-hidden="true" />
          {names.model[look.model]}
        </div>
        <div className={css.detailTools} role="group" aria-label="미리보기 확대">
          {(
            [
              ['full', '전체', '전신 보기'],
              ['face', '얼굴', '얼굴 확대'],
              ['outfit', '의상', '의상 확대'],
              ['plaza', '광장', '광장에서 보는 크기'],
            ] as const
          ).map(([id, title, label]) => (
            <button
              type="button"
              key={id}
              aria-label={label}
              title={label}
              aria-pressed={detail === id}
              {...previewSelection(() => setDetail(id))}>
              {title}
            </button>
          ))}
        </div>
        <div
          className={css.orbit}
          role="slider"
          tabIndex={0}
          aria-label="아바타 회전"
          aria-valuemin={0}
          aria-valuemax={357}
          aria-valuenow={angle}
          aria-valuetext={angle + '도'}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return;
            drag.current = { id: event.pointerId, x: event.clientX, angle };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const d = drag.current;
            if (d?.id === event.pointerId) rotate(d.angle + (event.clientX - d.x) * 1.25);
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
          onKeyDown={(event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            rotate(event.key === 'Home' ? 0 : event.key === 'End' ? 357 : angle + (event.key === 'ArrowLeft' ? -15 : 15));
          }}>
          <span className={css.plinth} aria-hidden="true" />
          <AvatarSprite ref={sprite} look={look} resolution={detail === 'full' ? 384 : 512} animateIdle />
        </div>
        <div className={css.turnHint}>
          <Rotate3D size={15} />
          드래그해서 돌려보기
        </div>
      </div>
      <div className={css.previewControls}>
        <div className={css.views} aria-label="미리보기 방향">
          {(
            [
              [0, '앞'],
              [270, '옆'],
              [180, '뒤'],
            ] as const
          ).map(([a, label]) => (
            <button type="button" aria-pressed={angle === a} {...previewSelection(() => rotate(a))} key={a}>
              {label}
            </button>
          ))}
        </div>
        <div className={css.poseOptions} aria-label="미리보기 동작">
          {poses.map(([id, label, Icon]) => (
            <button type="button" aria-pressed={motion === id} key={id} {...previewSelection(() => {setMotion(id); setTake(t => t+1);})}>
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
      </div>
    </div></UiCopy>
  );
}

function Thumbnail({ look, crop = 'full' }: { look: AvatarLook; crop?: string }) {
  const holder = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const target = holder.current!;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: '40px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  return (
    <UiCopy><span ref={holder} className={css.thumbnail} data-crop={crop} aria-hidden="true">
      {visible && <AvatarSprite look={look} resolution={112} />}
    </span></UiCopy>
  );
}

function optionCrop(part: Part, value: string) {
  if (part === 'model') return 'character';
  if (part === 'shoes') return 'shoes';
  if (part === 'bottom') return 'bottom';
  if (part === 'top' || value === 'satchel' || value === 'scarf' || value === 'bookbag') return 'top';
  return 'head';
}

function PartPicker({
  part,
  draft,
  onChange,
  disabled,
  allowed,
}: {
  part: Part;
  draft: AvatarLook;
  onChange: (look: AvatarLook) => void;
  disabled: boolean;
  allowed?: AllowedParts;
}) {
  const swatch = part === 'skin' || part === 'hairColor';
  return (
    <UiCopy><fieldset className={css.picker} data-avatar-part={part} disabled={disabled}>
      <legend>{part === 'skin' && (draft.model === 'miso' || draft.model === 'bomi') ? '털 색' : titles[part]}</legend>
      <div className={swatch ? css.swatches : css.choices}>
        {available(part,allowed).map((value) => {
          const selected = draft[part] === value,
            look = { ...draft, [part]: value };
          const picnicItemNames: Record<string, string> = { 'top/daisy':'버터색 데이지 가디건','bottom/skirt':draft.model === 'ken-picnic-v3' ? '올리브 반바지' : '세이지 플리츠 스커트',
            'hat/beret':'연두색 매듭 베레모','accessory/satchel':'소풍 크로스백' };
          const label = (isPicnicKen(draft.model) && picnicItemNames[part+'/'+value]) || (names[part] as Record<string, string>)[value];
          return (
            <button
              key={value}
              type="button"
              data-avatar-value={value}
              aria-pressed={selected}
              onClick={() => onChange(look)}
              title={label}>
              {swatch ? (
                <i style={{ background: '#' + avatarTone(look, part).toString(16).padStart(6, '0') }} />
              ) : (
                <Thumbnail look={part === 'model' ? modelLook(look.model) : look} crop={optionCrop(part, value)} />
              )}
              <span>{label}</span>
              {selected && <Check size={12} className={css.tick} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </fieldset></UiCopy>
  );
}

export function AvatarEditor({
  draft,
  onChange,
  disabled,
  allowed,
}: {
  draft: AvatarLook;
  onChange: (look: AvatarLook) => void;
  disabled: boolean;
  allowed?: AllowedParts;
}) {
  const [category, setCategory] = useState(0);
  const history = useRef<AvatarLook[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const sections = useRef<(HTMLElement | null)[]>([]);
  const change = (next: AvatarLook) => {
    if (disabled || !canWear(next,allowed) || appearanceKey(next) === appearanceKey(draft)) return;
    history.current = [...history.current.slice(-19), draft];
    onChange(next);
  };
  function chooseGroup(index: number) {
    const target = sections.current[index];
    if (target && list.current) list.current.scrollTop = target.offsetTop;
    setCategory(index);
  }
  function onScroll() {
    const element = list.current;
    if (!element) return;
    if (element.scrollTop > 0 && element.scrollTop + element.clientHeight >= element.scrollHeight - 2) {
      setCategory(groups.length - 1);
      return;
    }
    let active = 0;
    sections.current.forEach((section, i) => {
      if (section && section.offsetTop <= element.scrollTop + 12) active = i;
    });
    setCategory(active);
  }
  function shuffle() {
    const random = <K extends Part,>(part: K) => {
      const values = available(part,allowed);
      return (values[Math.floor(Math.random()*values.length)] ?? draft[part]) as AvatarLook[K];
    };
    const next = {
      ...draft,
      top: random('top'), bottom: random('bottom'), shoes: random('shoes'), hat: random('hat'), accessory: random('accessory'),
    };
    if (appearanceKey(next) === appearanceKey(draft)) {
      const part = outfitParts.find(part => available(part,allowed).some(value=>value!==draft[part]));
      if (part) Object.assign(next,{[part]:available(part,allowed).find(value=>value!==draft[part])});
    }
    change(next);
  }
  return (
    <UiCopy><div className={css.editor}>
      <Turntable look={draft} />
      <div className={css.catalog}>
        <nav className={css.categories} aria-label="꾸미기 종류">
          {groups.map((group, i) => (
            <button
              key={group.label}
              type="button"
              aria-current={category === i ? 'true' : undefined}
              aria-controls={'wardrobe-group-' + i}
              onClick={() => chooseGroup(i)}>
              {group.label}
            </button>
          ))}
        </nav>
        <div ref={list} className={css.catalogScroll} onScroll={onScroll}>
          {groups.map((group, i) => (
            <section
              id={'wardrobe-group-' + i}
              key={group.label}
              ref={(element) => {
                sections.current[i] = element;
              }}
              aria-label={group.label}>
              {group.parts.map((part) => (
                <PartPicker key={part} part={part} draft={draft} onChange={change} disabled={disabled} allowed={allowed} />
              ))}
              {i === 0 && (
                <>
                  <div className={css.collectionHead}>
                    <h3>한 벌로 입어보기</h3>
                    <div>
                      <button type="button" disabled={disabled} onClick={shuffle}>
                        <Shuffle size={15} />
                        랜덤 코디
                      </button>
                      <button
                        type="button"
                        aria-label="마지막 변경 되돌리기"
                        title="마지막 변경 되돌리기"
                        disabled={disabled || !history.current.length}
                        onClick={() => {
                          const previous = history.current.pop();
                          if (previous) onChange(previous);
                        }}>
                        <Undo2 size={15} />
                      </button>
                    </div>
                  </div>
                  <div className={css.presets}>
                    {presets.map((preset) => {
                      const outfit = isPicnicKen(draft.model) && preset.name === '봄날의 소풍' ? picnicKenLook(draft.model) : { ...draft, ...preset.items };
                      if (!canWear(outfit,allowed)) return null;
                      const selected = appearanceKey(draft) === appearanceKey(outfit);
                      return (
                        <button
                          type="button"
                          key={preset.name}
                          aria-pressed={selected}
                          disabled={disabled}
                          style={{ '--card-colour': preset.colour } as CSSProperties}
                          onClick={() => change(outfit)}>
                          <Thumbnail look={outfit} />
                          <strong>{preset.name}</strong>
                          {selected && <Check size={14} className={css.tick} />}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          ))}
        </div>
      </div>
    </div></UiCopy>
  );
}
