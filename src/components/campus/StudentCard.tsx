'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Home } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import { roomHref } from '@/lib/campus/room-visit';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import type { CharacterLook } from '@/lib/campus/character-look';
import { CARD_INTERESTS, CARD_LIMITS, CARD_THEMES, emptyCard, loadStudentCard, saveStudentCard, studentNumber, type CardFacts, type StudentCard } from '@/lib/campus/student-card';
import { CharacterPortrait } from './CharacterView';
import styles from './StudentCard.module.css';

export const LEVELS: Record<string, [string, string]> = {
  beginner: ['Beginner', '입문'], elementary: ['Elementary', '초급'], intermediate: ['Intermediate', '중급'], advanced: ['Advanced', '고급'], topik1: ['TOPIK I', 'TOPIK I'], topik2: ['TOPIK II', 'TOPIK II'],
};
const swatch: Record<string, string> = {
  blossom: 'linear-gradient(135deg,#fff8f5 45%,#e07f9d)', hanbok: 'linear-gradient(135deg,#f2faf6 45%,#3a9b88)', palace: 'linear-gradient(135deg,#fbf2dc 45%,#c2472f)',
  seoul: 'linear-gradient(135deg,#181b40 45%,#9d98ff)', jeju: 'linear-gradient(135deg,#f0f9fc 45%,#2c8cc2)', maple: 'linear-gradient(135deg,#fcf2dc 45%,#d6732a)',
};

/** The taegeuk: red above, blue below, turning into each other. */
function Taegeuk({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 100 100" aria-hidden="true">
    <path fill="#c8302c" d="M0 50a50 50 0 0 1 100 0a25 25 0 0 1-50 0a25 25 0 0 0-50 0z" />
    <path fill="#2b55a3" d="M0 50a50 50 0 0 0 100 0a25 25 0 0 1-50 0a25 25 0 0 0-50 0z" />
  </svg>;
}

/** The student ID card. `name` is the name on the account; the nickname, when there is one, is what the card shows. */
export function StudentIdCard({ studentId, card, facts, name, flag, character }: {
  studentId: string; card: StudentCard; facts: CardFacts; name: string; flag?: string | null; character?: CharacterLook | null;
}) {
  const { t } = useSchoolLanguage();
  const level = facts.level ? LEVELS[facts.level] : null;
  return <article className={styles.card} data-theme={card.theme} data-student-card="">
    <Taegeuk className={styles.mark} />
    <header className={styles.school}><Taegeuk /><b translate="no">GO SSAEM 고쌤 학교</b><span>{t('Student ID', '학생증')}</span></header>
    <div className={styles.main}>
      <span className={styles.photo}>{character && <CharacterPortrait look={character} view="face" />}</span>
      <div className={styles.who}>
        <h3><span translate="no">{card.nickname || name}</span><ProfileFlag flag={flag} symbolOnly /></h3>
        <small>{level ? t(level[0], level[1]) + ' · ' : ''}{t('Korean learner', '한국어 학습자')}</small>
        {card.favoriteWord && <span className={styles.word} title={t('Favourite Korean word', '좋아하는 한국어')} lang="ko" translate="no">{card.favoriteWord}</span>}
        {card.intro && <p translate="no" dir="auto">{card.intro}</p>}
      </div>
    </div>
    <footer className={styles.foot}>
      <div className={styles.tags}>{card.interests.map(key => {
        const item = CARD_INTERESTS.find(interest => interest.key === key);
        return item && <span key={key}>{item.icon} {t(item.en, item.ko)}</span>;
      })}</div>
      <div className={styles.number}><span>{t('Student no.', '학번')}</span><b>{studentNumber(studentId, facts.joined)}</b></div>
    </footer>
  </article>;
}

/** Another student's card, as they chose to share it. */
export function StudentCardView({ studentId, name, flag, character, from }: { studentId: string; name: string; flag?: string | null; character?: CharacterLook | null; /** The classroom this card was opened in, so a teacher's visit to the room leads back to it. */ from?: string }) {
  const { t } = useSchoolLanguage();
  const [state, setState] = useState<{ card: StudentCard | null; facts: CardFacts } | 'error' | null>(null);
  useEffect(() => {
    let live = true;
    setState(null);
    loadStudentCard(studentId).then(result => { if (live) setState(result); }).catch(() => { if (live) setState('error'); });
    return () => { live = false; };
  }, [studentId]);
  if (state === null) return <p className={styles.notice} role="status">{t('Opening the card…', '학생증을 여는 중…')}</p>;
  if (state === 'error') return <p className={styles.notice} role="alert">{t('The card could not be opened.', '학생증을 열지 못했어요.')}</p>;
  // No card yet, or a private one: only what the plaza already shows — the name and the flag.
  return <div className={styles.view}>
    <StudentIdCard studentId={studentId} card={state.card ?? emptyCard} facts={state.facts} name={name} flag={flag} character={character} />
    {!state.card && <p className={styles.notice}>{t('This student has not shared a profile yet.', '아직 프로필을 공개하지 않은 학생이에요.')}</p>}
    {/* A shared card opens the door: the room behind it can be visited. */}
    {state.card?.isPublic && <Link href={roomHref(studentId) + (from ? '?from=' + encodeURIComponent(from) : '')} prefetch={false} className={styles.visit} data-card-visit=""><Home size={16} aria-hidden />{t('Visit their room', '방에 놀러 가기')}</Link>}
  </div>;
}

/** Make your own card: nickname, a few words, what you love about Korea, and the colours. The preview follows as you type. */
export function StudentCardEditor({ studentId, name, flag, character }: { studentId: string; name: string; flag?: string | null; character?: CharacterLook | null }) {
  const { t } = useSchoolLanguage();
  const [card, setCard] = useState<StudentCard | null>(null);
  const [facts, setFacts] = useState<CardFacts>({ joined: null, level: null });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    let live = true;
    loadStudentCard(studentId).then(result => { if (live) { setCard(result.card ?? emptyCard); setFacts(result.facts); } })
      .catch(() => { if (live) { setCard(emptyCard); setNote({ ok: false, text: t('Your card could not be loaded.', '학생증을 불러오지 못했어요.') }); } });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loaded once for this student.
  }, [studentId]);
  if (!card) return <p className={styles.notice} role="status">{t('Loading your card…', '학생증을 불러오는 중…')}</p>;
  const set = (patch: Partial<StudentCard>) => { setCard({ ...card, ...patch }); setNote(null); };
  const nickname = card.nickname.trim(), short = nickname.length === 1;
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!card || short || busy) return;
    setBusy(true);
    try {
      await saveStudentCard(studentId, card);
      setNote({ ok: true, text: t('Saved. Your nickname shows on campus the next time you enter.', '저장했어요. 닉네임은 다음에 캠퍼스에 들어갈 때부터 보여요.') });
    } catch { setNote({ ok: false, text: t('That could not be saved. Check the nickname and try again.', '저장하지 못했어요. 닉네임을 확인하고 다시 시도해 주세요.') }); }
    setBusy(false);
  }
  return <div className={styles.editor} data-student-card-editor="">
    <div className={styles.preview}>
      <StudentIdCard studentId={studentId} card={card} facts={facts} name={name} flag={flag} character={character} />
      <small>{card.isPublic ? t('This is what other students see.', '다른 학생에게 이렇게 보여요.') : t('Private: other students see only your name and flag.', '비공개: 다른 학생에게는 이름과 국기만 보여요.')}</small>
    </div>
    <form className={styles.form} onSubmit={save}>
      <label className={styles.field}><span>{t('Nickname', '닉네임')}<small>{nickname.length}/{CARD_LIMITS.nickname}</small></span>
        <input type="text" value={card.nickname} maxLength={CARD_LIMITS.nickname} placeholder={name} onChange={event => set({ nickname: event.target.value })} aria-invalid={short} />
        {short && <small role="alert">{t('Use at least 2 characters, or leave it empty to use your name.', '2자 이상 입력하거나, 비워 두면 이름을 써요.')}</small>}</label>
      <label className={styles.field}><span>{t('Favourite Korean word', '좋아하는 한국어')}<small>{card.favoriteWord.length}/{CARD_LIMITS.word}</small></span>
        <input type="text" lang="ko" value={card.favoriteWord} maxLength={CARD_LIMITS.word} placeholder="화이팅!" onChange={event => set({ favoriteWord: event.target.value })} /></label>
      <label className={styles.field}><span>{t('About me', '한 줄 소개')}<small>{card.intro.length}/{CARD_LIMITS.intro}</small></span>
        <textarea value={card.intro} maxLength={CARD_LIMITS.intro} placeholder={t('Why are you learning Korean?', '한국어를 배우는 이유를 적어 보세요.')} onChange={event => set({ intro: event.target.value })} /></label>
      <fieldset className={styles.field}><legend>{t('What I love about Korea', '내가 좋아하는 한국')}<small>{card.interests.length}/{CARD_LIMITS.interests}</small></legend>
        <div className={styles.chips}>{CARD_INTERESTS.map(item => {
          const on = card.interests.includes(item.key);
          return <button key={item.key} type="button" aria-pressed={on} disabled={!on && card.interests.length >= CARD_LIMITS.interests}
            onClick={() => set({ interests: on ? card.interests.filter(key => key !== item.key) : [...card.interests, item.key] })}>{item.icon} {t(item.en, item.ko)}</button>;
        })}</div></fieldset>
      <fieldset className={styles.field}><legend>{t('Card colours', '학생증 색')}</legend>
        <div className={styles.themes}>{CARD_THEMES.map(theme => <button key={theme.key} type="button" aria-pressed={card.theme === theme.key} onClick={() => set({ theme: theme.key })}>
          <i style={{ background: swatch[theme.key] }} />{t(theme.en, theme.ko)}</button>)}</div></fieldset>
      <label className={styles.public}><input type="checkbox" checked={card.isPublic} onChange={event => set({ isPublic: event.target.checked })} />
        <span><b>{t('Show my card to other students', '다른 학생에게 학생증 공개')}</b><small>{t('Only signed-in students can open it. Your email and real account details are never shown.', '로그인한 학생만 볼 수 있어요. 이메일과 계정 정보는 보이지 않아요.')}</small></span></label>
      <div className={styles.save}><button type="submit" disabled={busy || short}>{busy ? t('Saving…', '저장 중…') : t('Save my card', '학생증 저장')}</button>
        {note && <span role={note.ok ? 'status' : 'alert'} className={styles.notice}>{note.text}</span>}</div>
    </form>
  </div>;
}
