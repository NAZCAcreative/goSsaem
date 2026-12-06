'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CircleDot, Feather, Heart } from 'lucide-react';
import type { CampusAnimal } from '@/lib/campus/campus-animals';
import type { SceneMap } from '@/lib/campus/scene-map';
import { useUiLanguage } from '@/lib/i18n/language';
import { mountAnimalPlay, offersPlay, type GroundAnimalState } from './animal-play';
import styles from './CampusAnimalActor.module.css';

export function CampusAnimalActor({ animal, map }: { animal: CampusAnimal; map: SceneMap }) {
  const { lang, t } = useUiLanguage();
  const actor = useRef<HTMLButtonElement>(null), offer = useRef<HTMLButtonElement>(null);
  const ball = useRef<HTMLSpanElement>(null), feather = useRef<HTMLButtonElement>(null);
  const message = useRef<HTMLDivElement>(null);
  const nextFocus = useRef<'animal' | 'toy'>();
  const [state, setState] = useState<GroundAnimalState>('idle');
  const start = animal.stops[0], dog = animal.species === 'dog';

  useEffect(() => mountAnimalPlay(animal, map, {
    actor: actor.current!, offer: offer.current!, toy: dog ? ball.current! : feather.current!, message: message.current!,
  }, (next, focus) => { nextFocus.current = focus; setState(next); }), [animal, dog, map]);
  useLayoutEffect(() => {
    if (nextFocus.current) (nextFocus.current === 'toy' ? feather : actor).current?.focus({ preventScroll: true });
    nextFocus.current = undefined;
  }, [state]);

  const label = animal.name[lang] + ' · ' + animal.action[lang];
  const playLabel = dog ? t('Throw the ball', '공 던지기') : t('Play with a feather', '깃털 꺼내기');
  const playPrompt = {
    reacting: animal.reaction[lang],
    offering: t('Fetched it! Another throw?', '공 가져왔어! 한 번 더?'),
    stalking: t('Tap the feather or drag and release it.', '깃털을 톡 누르거나 끌었다 놓아 봐.'),
    caught: t('Got it! This feather is mine.', '잡았다! 깃털은 내 거야.'),
  };
  const caption = state in playPrompt ? playPrompt[state as keyof typeof playPrompt] : '';
  const PlayIcon = dog ? CircleDot : Feather;
  const foot = { left: start.x, top: start.y };
  return <>
    <button ref={actor} type="button" className={styles.animal} aria-label={label}
      data-campus-animal={animal.id} data-species={animal.species} data-animal-palette={animal.palette} data-state={state}
      style={{ ...foot, zIndex: Math.round(start.y * 10) }}>
      <span className={styles.art} aria-hidden="true" />
      <span className={styles.hint} aria-hidden="true">{label}</span>
    </button>
    <div ref={message} className={styles.message} data-species={animal.species} data-animal-reply-for={animal.id} style={foot}>
      <span role="status" className="sr-only">{caption}</span>
      <div hidden={!caption} className={styles.playMenu}>
        <span className={styles.playCaption} aria-hidden="true" data-animal-response={caption ? '' : undefined}>
          {offersPlay(state) && <Heart size={16} />}{caption}
        </span>
        <button ref={offer} hidden={!offersPlay(state)} type="button" className={styles.playButton} data-animal-play={animal.id}>
          <PlayIcon size={17} aria-hidden="true" />{playLabel}
        </button>
      </div>
    </div>
    {dog
      ? <span ref={ball} aria-hidden="true" hidden={state !== 'throwing' && state !== 'chasing'}
          className={styles.ball} data-animal-prop={animal.id} />
      : <button ref={feather} type="button" hidden={!['stalking', 'swatting', 'pouncing'].includes(state)}
          data-animal-toy={animal.id} data-playing={state} className={styles.feather}
          aria-label={t('Dangle the feather for ' + animal.name.en, animal.name.ko + '에게 깃털 흔들기')} />}
  </>;
}
