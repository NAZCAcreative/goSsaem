'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Check, ChevronDown, PartyPopper, ScrollText, Sparkles } from 'lucide-react';
import { useSchoolLanguage } from '@/components/school/SchoolUI';
import styles from './CampusQuests.module.css';

export type Quest = { id: string; label: string; done: boolean; go?: { label: string; run: () => void } };

/** Small paper pieces that burst once when a quest is finished. Decoration only. */
function Confetti() {
  return <span className={styles.confetti} aria-hidden="true">{Array.from({ length: 14 }, (_, index) =>
    <i key={index} style={{ '--turn': index * 26 + 'deg', '--reach': 46 + (index % 4) * 16 + 'px', '--hue': index * 47 % 360 } as CSSProperties} />)}</span>;
}

/**
 * A short list of things to try, ticked off as the visitor does them. `quests` carries the state;
 * this only shows it and celebrates each new tick.
 */
export function QuestBoard({ title, quests, reward, collapsible = true, startOpen = true, className = '' }: {
  title: string; quests: Quest[]; reward?: ReactNode; collapsible?: boolean; startOpen?: boolean; className?: string;
}) {
  const { t } = useSchoolLanguage();
  const done = quests.filter(quest => quest.done).length, all = done === quests.length;
  const [open, setOpen] = useState(startOpen);
  useEffect(() => { setOpen(startOpen); }, [startOpen]);
  const [cheer, setCheer] = useState(0);
  const before = useRef(done);
  useEffect(() => {
    if (done > before.current) setCheer(value => value + 1);
    before.current = done;
  }, [done]);
  useEffect(() => {
    if (!cheer) return;
    const timer = setTimeout(() => setCheer(0), 2400);
    return () => clearTimeout(timer);
  }, [cheer]);
  return <section className={styles.board + ' ' + className} data-quest-board="" data-complete={all || undefined} aria-label={title}>
    <button type="button" className={styles.head} aria-expanded={open} disabled={!collapsible} onClick={() => setOpen(value => !value)}>
      <ScrollText size={16} aria-hidden /><b>{title}</b>
      <span className={styles.count} data-quest-count="">{done}/{quests.length}</span>
      {collapsible && <ChevronDown size={15} aria-hidden />}
    </button>
    <span className={styles.meter} aria-hidden="true"><i style={{ width: (quests.length ? done / quests.length * 100 : 0) + '%' }} /></span>
    {open && <ol className={styles.list}>{quests.map(quest => <li key={quest.id} data-quest={quest.id} data-done={quest.done || undefined}>
      <span className={styles.tick} aria-hidden="true">{quest.done && <Check size={13} strokeWidth={3.2} />}</span>
      <span className={styles.label}>{quest.label}{quest.done && <span className={styles.hidden}> · {t('done', '완료')}</span>}</span>
      {!quest.done && quest.go && <button type="button" className={styles.go} onClick={quest.go.run}>{quest.go.label}</button>}
    </li>)}</ol>}
    {open && all && reward && <p className={styles.reward}><PartyPopper size={16} aria-hidden />{reward}</p>}
    <span className={styles.live} role="status">{cheer > 0 && <span key={cheer} className={styles.cheer}><Sparkles size={15} aria-hidden />
      {all ? t('All quests complete!', '퀘스트를 모두 끝냈어요!') : t('Quest complete!', '퀘스트 완료!')}<Confetti /></span>}</span>
  </section>;
}

/** Ticks kept for one day on this device, so quests survive a walk into another map and start again tomorrow. */
export function useDailyQuests(owner: string) {
  const [done, setDone] = useState<string[]>([]);
  const key = 'gossaem-quests-' + owner;
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null') as { day?: string; done?: unknown } | null;
      if (saved?.day === new Date().toDateString() && Array.isArray(saved.done)) setDone(saved.done.filter((id): id is string => typeof id === 'string'));
    } catch { /* Start with nothing ticked. */ }
  }, [key]);
  const complete = useCallback((id: string) => setDone(previous => {
    if (previous.includes(id)) return previous;
    const next = [...previous, id];
    try { localStorage.setItem(key, JSON.stringify({ day: new Date().toDateString(), done: next })); } catch { /* Kept for this visit only. */ }
    return next;
  }), [key]);
  return { done, complete };
}
