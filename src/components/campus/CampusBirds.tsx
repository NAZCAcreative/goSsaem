'use client';

import { Fragment, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Music2 } from 'lucide-react';
import { birdPosition, createBirdFlock, nextBirdOuting, planBirdFlight, planSoloFlights, type BirdOuting, type BirdPhase, type FlockMember } from '@/lib/campus/bird-flock';
import type { CampusAnimal } from '@/lib/campus/campus-animals';
import type { Point } from '@/lib/campus/plaza-map';
import { useUiLanguage } from '@/lib/i18n/language';
import shared from './CampusAnimalActor.module.css';
import styles from './CampusBirds.module.css';

const companions = [
  { ko: '나래', en: 'Narae' }, { ko: '포롱이', en: 'Porong' }, { ko: '새미', en: 'Saemi' },
];

export function CampusBirds({ animal }: { animal: CampusAnimal }) {
  const { lang } = useUiLanguage();
  const group = useRef<HTMLDivElement>(null);
  const [flock, setFlock] = useState<FlockMember[]>([]);
  const [replies, setReplies] = useState<number[]>([]);
  useEffect(() => { setFlock(createBirdFlock(animal.stops)); }, [animal]);

  useEffect(() => {
    if (!flock.length || !group.current) return;
    const buttons = group.current.querySelectorAll<HTMLButtonElement>('[data-campus-animal]');
    const shadows = group.current.querySelectorAll<HTMLElement>('[data-animal-shadow]');
    const messages = group.current.querySelectorAll<HTMLElement>('[data-animal-reply-for]');
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const birds = flock.map((member, i) => ({
      button: buttons[i], shadow: shadows[i], message: messages[i], point: member.perch,
      height: 0, elapsed: 0, holdUntil: 0, greeting: false, greetingTimer: 0,
    }));
    let frame = 0, timer = 0;
    const recent: BirdOuting[] = [];
    function place(i: number, point: Point, height: number, phase: BirdPhase) {
      const bird = birds[i], { button, shadow } = bird;
      if (!bird.greeting && Math.abs(point.x - bird.point.x) > .02) button.dataset.facing = point.x < bird.point.x ? 'left' : 'right';
      bird.point = point;
      bird.height = height;
      button.dataset.birdPhase = phase;
      button.dataset.state = bird.greeting ? 'reacting' : height > 0 ? 'flying' : 'idle';
      button.toggleAttribute('data-airborne', height > 0);
      button.style.left = point.x + 'px';
      button.style.top = (point.y - height) + 'px';
      button.style.zIndex = String(Math.round((point.y + height) * 10));
      button.style.setProperty('--flight-height', height + 'px');
      shadow.style.left = point.x + 'px';
      shadow.style.top = point.y + 'px';
      shadow.style.zIndex = String(Math.round(point.y * 10) - 1);
      shadow.style.opacity = String(1 - height / 185);
      shadow.style.setProperty('--shadow-scale', String(1 - height / 300));
    }
    function depart() {
      const outing = nextBirdOuting(recent);
      if (recent.length === 2) recent.shift();
      recent.push(outing);
      const perches = birds.map(bird => bird.point);
      const tracks = outing === 'flock' ? planBirdFlight(animal.stops, perches) : planSoloFlights(animal.stops, perches);
      for (const bird of birds) {
        bird.elapsed = 0;
        bird.button.dataset.birdOuting = outing;
      }
      let last = performance.now();
      function tick(now: number) {
        const dt = now - last;
        last = now;
        let inFlight = false;
        tracks.forEach((track, i) => {
          const bird = birds[i];
          if (now >= bird.holdUntil) bird.elapsed += dt;
          const pose = birdPosition(track, bird.elapsed);
          if (bird.height !== pose.height || bird.point.x !== pose.point.x || bird.point.y !== pose.point.y ||
              bird.button.dataset.birdPhase !== pose.phase) place(i, pose.point, pose.height, pose.phase);
          if (!pose.finished) inFlight = true;
        });
        if (inFlight) frame = requestAnimationFrame(tick);
        else timer = window.setTimeout(depart, 2200 + Math.random() * 3100);
      }
      frame = requestAnimationFrame(tick);
    }
    function reset() {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      recent.length = 0;
      birds.forEach((bird, i) => {
        window.clearTimeout(bird.greetingTimer);
        bird.greeting = false;
        bird.holdUntil = 0;
        delete bird.button.dataset.birdOuting;
        place(i, bird.point, 0, 'perched');
      });
      setReplies([]);
      if (!calm.matches && !document.hidden) timer = window.setTimeout(depart, 700 + Math.random() * 850);
    }
    const removeListeners = birds.map((bird, i) => {
      function catchBird() {
        if (bird.height && !bird.greeting) bird.holdUntil = performance.now() + 1200;
      }
      function greet() {
        window.clearTimeout(bird.greetingTimer);
        bird.greeting = true;
        bird.holdUntil = performance.now() + 3600;
        const player = group.current?.closest('[data-plaza-world]')?.querySelector<HTMLElement>('[data-plaza-player]');
        if (player) bird.button.dataset.facing = Number(player.dataset.x) < bird.point.x ? 'left' : 'right';
        bird.button.dataset.state = 'reacting';
        bird.message.style.left = bird.point.x + 'px';
        bird.message.style.top = (bird.point.y - bird.height) + 'px';
        setReplies(previous => previous.includes(i) ? previous : [...previous, i]);
        window.dispatchEvent(new CustomEvent('campus-animal-greeting', { detail: 'bird' }));
        bird.greetingTimer = window.setTimeout(() => {
          bird.greeting = false;
          bird.button.dataset.state = bird.height ? 'flying' : 'idle';
          setReplies(previous => previous.filter(index => index !== i));
        }, 3600);
      }
      bird.button.addEventListener('focus', catchBird);
      bird.button.addEventListener('pointerenter', catchBird);
      bird.button.addEventListener('click', greet);
      return () => {
        bird.button.removeEventListener('focus', catchBird);
        bird.button.removeEventListener('pointerenter', catchBird);
        bird.button.removeEventListener('click', greet);
        window.clearTimeout(bird.greetingTimer);
      };
    });
    reset();
    calm.addEventListener('change', reset);
    document.addEventListener('visibilitychange', reset);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      for (const remove of removeListeners) remove();
      calm.removeEventListener('change', reset);
      document.removeEventListener('visibilitychange', reset);
    };
  }, [animal, flock]);

  const members = flock.length ? flock : [{ perch: animal.stops[0], size: 56, flapSeconds: .34, flapOffset: 0 }];
  return <div ref={group} className={styles.flock}>
    {members.map(({ perch, size, flapSeconds, flapOffset }, i) => {
      const id = i ? animal.id + '-' + (i + 1) : animal.id;
      const name = i ? companions[i - 1] : animal.name;
      const label = name[lang] + ' · ' + animal.action[lang];
      const anchor = { left: perch.x, top: perch.y };
      const spriteStyle = { ...anchor, zIndex: Math.round(perch.y * 10), '--size': size + 'px',
        '--flap-speed': flapSeconds + 's', '--flap-delay': flapOffset + 's' } as CSSProperties;
      return <Fragment key={id}>
        <span className={styles.shadow} aria-hidden="true" data-animal-shadow={id}
          style={{ ...anchor, zIndex: Math.round(perch.y * 10) - 1 }} />
        <button type="button" aria-label={label} className={shared.animal + ' ' + styles.bird} style={spriteStyle}
          data-campus-animal={id} data-animal-palette={(animal.palette + i) % 4}
          data-bird-flock={animal.id} data-bird-phase="perched" data-species="bird" data-state="idle">
          <span className={shared.art + ' ' + styles.wing} aria-hidden="true" />
          <span className={shared.hint + ' ' + styles.hint} aria-hidden="true">{label}</span>
        </button>
        <span className={shared.message + ' ' + styles.message} data-species="bird" data-animal-reply-for={id}
          role="status" aria-live="polite" aria-atomic="true" style={{ '--size': size + 'px' } as CSSProperties}>
          {replies.includes(i) && <span className={shared.response} data-animal-response="">
            <Music2 size={18} aria-hidden="true" />{animal.reaction[lang]}
          </span>}
        </span>
      </Fragment>;
    })}
  </div>;
}
