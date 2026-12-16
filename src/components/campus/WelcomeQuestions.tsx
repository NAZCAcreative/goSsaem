'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { saveCharacter } from '@/app/(main)/student/profile/avatar/actions';
import { genderCharacterLook, readCharacterLook } from '@/lib/campus/character-look';
import { announceCharacterChange } from '@/lib/campus/character-signal';
import { AGE_GROUPS, WELCOME_LEVELS, WELCOME_METHODS, WELCOME_REASONS, saveWelcome, saveWelcomeMore, useStudentWelcome, welcomeKey, type Welcome } from '@/lib/campus/student-welcome';
import { useUiLanguage } from '@/lib/i18n/language';
import { useAuthStore } from '@/stores/auth-store';
import styles from './WelcomeQuestions.module.css';

const MY_ROOM = '/student/campus/room/mine';
type Answers = { gender: string | null; age: string | null; level: string | null; reasons?: string[]; methods?: string[] };

/** Shown once to a student who has just come in: see `WelcomeQuestions`. Nothing is drawn for anyone else. */
export function WelcomeGate() {
  const user = useAuthStore(state => state.user), path = usePathname();
  // Asked at home only (the room, or the plaza): never over a booking, a payment or a page opened in a layer, which it would pull the student out of.
  const student = user?.role === 'student' && (path === MY_ROOM || path === '/student/campus/plaza') ? user : null;
  const { data } = useStudentWelcome(student?.id);
  return student && data && !data.welcomed ? <WelcomeQuestions key={student.id} id={student.id} name={student.name} /> : null;
}

/**
 * The first visit. A few questions come one at a time, each fading in and going out when it is answered: who they are, their age and
 * how well they know Korean. Any of them can be passed over. The answers furnish their room and choose the character they start with.
 */
function WelcomeQuestions({ id, name }: { id: string; name: string }) {
  const { t } = useUiLanguage(), router = useRouter(), queries = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { const el = dialog.current!; el.showModal(); return () => el.close(); }, []);
  const [step, setStep] = useState(0), [leaving, setLeaving] = useState(false);
  const [answers, setAnswers] = useState<Answers>({ gender: null, age: null, level: null });
  const [state, setState] = useState<'asking' | 'saving' | 'failed'>('asking');
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // An answer lets its question fade before the next one comes.
  function next(change?: Partial<Answers>) {
    if (leaving) return;
    if (change) setAnswers(before => ({ ...before, ...change }));
    setLeaving(true);
    timer.current = window.setTimeout(() => { setStep(now => now + 1); setLeaving(false); }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 520);
  }
  async function finish(given: Answers, to: string | null) {
    if (state === 'saving') return;
    setState('saving');
    if (!await saveWelcome(given)) { setState('failed'); return; }
    // The two lists are a help to the school, not a condition: the room opens even when they could not be kept.
    if (given.reasons?.length || given.methods?.length) await saveWelcomeMore(given.reasons ?? [], given.methods ?? []);
    const gender = given.gender === 'm' || given.gender === 'f' ? given.gender : null;
    // Someone who has not made a character starts with a boy or a girl, as they said.
    if (gender) try {
      const saved = await fetch('/api/campus/avatar?view=character', { cache: 'no-store' });
      if (saved.ok && !readCharacterLook(await saved.json())) {
        const look = genderCharacterLook(gender);
        if (await saveCharacter(id, look)) { queries.setQueryData(['campus-character', id], look); void announceCharacterChange(id); }
      }
    } catch { /* The room still opens; a character can be made there. */ }
    queries.setQueryData<Welcome>(welcomeKey(id), { welcomed: true, gender, age: given.age });
    if (to) router.push(to);
  }
  const ages: Record<string, string> = { teens: t('Teens', '10대'), twenties: t('Twenties', '20대'), thirties: t('Thirties', '30대'), forties: t('Forties', '40대'), fifties: t('Fifties or older', '50대 이상') };
  const levels: Record<string, string> = { beginner: t('We have only just said hello', '이제 막 인사를 나눴어요'), elementary: t('We trade short sentences', '짧은 말은 주고받아요'),
    intermediate: t('We can talk about my day', '하루 이야기를 나눌 수 있어요'), advanced: t('We are old friends', '오랜 친구처럼 편해요') };
  const reasons: Record<string, string> = { culture: t('K-pop, dramas and Korean culture', '케이팝·드라마·한국 문화'), travel: t('A trip to Korea', '한국 여행'), work_study: t('Work or study in Korea', '한국에서 일·공부'),
    topik: t('The TOPIK exam', 'TOPIK 시험'), family: t('Korean friends or family', '한국인 친구·가족'), interest: t('I simply like it', '그냥 좋아서') };
  const methods: Record<string, string> = { apps: t('Language apps', '언어 학습 앱'), videos: t('YouTube and videos', '유튜브·영상'), private: t('One-to-one online lessons', '1:1 온라인 수업'),
    group: t('Group classes', '그룹 수업'), books: t('Books on my own', '책으로 혼자'), none: t('I have not started yet', '아직 시작 전이에요') };
  // A question that takes several answers: each is pressed on or off, and a button moves on.
  const pick = (key: 'reasons' | 'methods', value: string) => setAnswers(before => { const had = before[key] ?? []; return { ...before, [key]: had.includes(value) ? had.filter(one => one !== value) : [...had, value] }; });
  const pass = <button type="button" className={styles.skip} onClick={() => next()}>{t('I would rather not say', '말하지 않을래요')}</button>;
  const busy = state === 'saving';

  return <dialog ref={dialog} className={styles.veil} aria-label={t('Welcome', '환영 인사')} data-welcome="" data-welcome-step={step} onCancel={event => event.preventDefault()}>
    <div key={step} className={styles.step} data-leaving={leaving || undefined}>
      {step === 0 && <>
        <p className={styles.small}>{t('GoSsaem School', '고쌤 학교')}</p>
        <h2 className={styles.ask}>{t('Welcome, ', '')}<span translate="no">{name}</span>{t('.', ' 님, 어서 오세요.')}</h2>
        <p className={styles.why}>{t('Before you step inside, may I ask you five small things? Your room will be made ready with them.', '안으로 들어가기 전에, 다섯 가지만 살짝 여쭤볼게요. 그 대답으로 방을 준비해 둘게요.')}</p>
        <button type="button" className={styles.go} onClick={() => next()} data-welcome-start="">{t('Go ahead', '좋아요')}</button>
        <button type="button" className={styles.skip} disabled={busy} onClick={() => void finish({ gender: null, age: null, level: null }, null)} data-welcome-later="">{t('Not now', '다음에 할게요')}</button>
      </>}
      {step === 1 && <>
        <p className={styles.small}>{t('First', '하나')}</p>
        <h2 className={styles.ask}>{t('Who will be walking through this school?', '이 학교를 걸어 다닐 당신은 어떤 모습인가요?')}</h2>
        <p className={styles.why}>{t('Your character and your room start from this. You can change both whenever you like.', '캐릭터와 방을 그 모습에 맞춰 둘게요. 언제든 바꿀 수 있어요.')}</p>
        <div className={styles.choices}>
          <button type="button" onClick={() => next({ gender: 'f' })} data-welcome-gender="f">{t('A girl', '여자예요')}</button>
          <button type="button" onClick={() => next({ gender: 'm' })} data-welcome-gender="m">{t('A boy', '남자예요')}</button>
        </div>
        {pass}
      </>}
      {step === 2 && <>
        <p className={styles.small}>{t('Second', '둘')}</p>
        <h2 className={styles.ask}>{t('Which season of life are you passing through?', '지금 인생의 어느 계절을 지나고 있나요?')}</h2>
        <p className={styles.why}>{t('Only you can see this. It helps us shape the school around its students.', '나만 볼 수 있어요. 학교를 학생들에게 맞게 가꾸는 데만 쓸게요.')}</p>
        <div className={styles.choices}>{AGE_GROUPS.map(age => <button key={age} type="button" onClick={() => next({ age })} data-welcome-age={age}>{ages[age]}</button>)}</div>
        {pass}
      </>}
      {step === 3 && <>
        <p className={styles.small}>{t('Third', '셋')}</p>
        <h2 className={styles.ask}>{t('How close are you and Korean these days?', '한국어와는 요즘 얼마나 가까운 사이인가요?')}</h2>
        <p className={styles.why}>{t('It is written on your profile, and you can change it whenever you like.', '프로필에 적어 둘게요. 언제든 바꿀 수 있어요.')}</p>
        <div className={styles.choices} data-stack="">{WELCOME_LEVELS.map(level => <button key={level} type="button" onClick={() => next({ level })} data-welcome-level={level}>{levels[level]}</button>)}</div>
        {pass}
      </>}
      {step === 4 && <>
        <p className={styles.small}>{t('Fourth', '넷')}</p>
        <h2 className={styles.ask}>{t('What brings you to Korean?', '어떤 이유로 한국어를 배우나요?')}</h2>
        <p className={styles.why}>{t('Choose as many as you like. It helps us open the lessons you want.', '여러 개 골라도 돼요. 원하는 수업을 여는 데 참고할게요.')}</p>
        <div className={styles.choices} data-stack="">{WELCOME_REASONS.map(one => <button key={one} type="button" aria-pressed={(answers.reasons ?? []).includes(one)} onClick={() => pick('reasons', one)} data-welcome-reason={one}>{reasons[one]}</button>)}</div>
        <button type="button" className={styles.go} onClick={() => next()} data-welcome-next="">{t('Next', '다음')}</button>
      </>}
      {step === 5 && <>
        <p className={styles.small}>{t('Last', '다섯')}</p>
        <h2 className={styles.ask}>{t('How do you learn Korean now?', '지금은 한국어를 어떻게 배우고 있나요?')}</h2>
        <p className={styles.why}>{t('Choose as many as you like.', '여러 개 골라도 돼요.')}</p>
        <div className={styles.choices} data-stack="">{WELCOME_METHODS.map(one => <button key={one} type="button" aria-pressed={(answers.methods ?? []).includes(one)} onClick={() => pick('methods', one)} data-welcome-method={one}>{methods[one]}</button>)}</div>
        <button type="button" className={styles.go} onClick={() => next()} data-welcome-next="">{t('Next', '다음')}</button>
      </>}
      {step >= 6 && <>
        <p className={styles.small}>{t('Thank you', '고마워요')}</p>
        <h2 className={styles.ask}>{t('The light is on in your room.', '당신의 방에 불을 켜 두었어요.')}</h2>
        <p className={styles.why}>{t('Books, a plant and your teachers’ words will fill it as you learn.', '수업을 들을수록 책과 화분, 쌤의 한마디로 채워질 거예요.')}</p>
        {state === 'failed' && <p className={styles.alert} role="alert">{t('That could not be saved. Please try again.', '저장하지 못했어요. 다시 시도해 주세요.')}</p>}
        <button type="button" className={styles.go} disabled={busy} onClick={() => void finish(answers, MY_ROOM)} data-welcome-done="">{busy ? t('Opening…', '여는 중…') : t('Go to the dorm', '기숙사로 가기')}</button>
      </>}
      {step > 0 && step < 6 && <div className={styles.dots} aria-hidden>{[1, 2, 3, 4, 5].map(dot => <i key={dot} data-on={dot <= step || undefined} />)}</div>}
    </div>
  </dialog>;
}
