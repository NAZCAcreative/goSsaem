'use client';

import { TIER_TONES } from './tones';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ListPager } from '@/components/shared/ListPager';
import { showToast } from '@/components/shared/Toast';
import { useUiLanguage } from '@/lib/i18n/language';
import { teacherNickname } from '@/lib/i18n/teacher-format';
import { LEVEL_RULES, LEVEL_TIERS, levelBoard, levelTier, myLevel } from '@/lib/queries/staffroom';
import { LevelBadge } from './Bits';
import { Glyph, Modal, plain } from './ShareDialogs';

/** The teacher's own level on the sharing page: where they stand and how far the next level is. */
export function LevelPanel({ owner }: { owner: string }) {
  const { t } = useUiLanguage();
  const [open, setOpen] = useState(false);
  const mine = useQuery({ queryKey: ['teacher-level', owner], queryFn: myLevel });
  const level = mine.data?.level;
  useEffect(() => {
    if (!level) return;
    const key = 'gossaem-teacher-level:' + owner, seen = Number(window.localStorage.getItem(key)) || 0;
    if (seen && level > seen) { const tier = levelTier(level); showToast(t(`Level up! You are now Lv.${level} ${tier.en} ${tier.step}.`, `등급이 올랐어요! Lv.${level} ${tier.ko} ${tier.step}`)); }
    if (level !== seen) window.localStorage.setItem(key, String(level));
  }, [level, owner, t]);
  if (!mine.data) return <div className="h-[104px] animate-pulse rounded-xl bg-white/60" aria-hidden="true" />;
  const data = mine.data, tier = levelTier(data.level);
  const span = data.next === null ? 1 : data.next - data.floor, done = data.next === null ? 1 : Math.min(1, (data.points - data.floor) / span);
  return <div data-my-level={data.level} className="rounded-xl border border-outline-variant/30 bg-white/90 p-4 shadow-sm">
    <div className="flex flex-wrap items-center gap-3">
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${TIER_TONES[tier.icon].tone}`}><Glyph name={tier.icon} className="!text-[28px]" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-on-surface-variant">{t('My level', '내 등급')}</p>
        <p className="whitespace-nowrap text-lg font-black leading-tight"><span translate="no">Lv.{data.level}</span> {t(tier.en, tier.ko)} {tier.step}</p>
      </div>
      <button className={plain + ' shrink-0'} onClick={() => setOpen(true)} data-level-open=""><Glyph name="military_tech" />{t('Levels', '등급 안내')}</button>
    </div>
    <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-surface-container-high" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(done * 100)} aria-label={t('Progress to the next level', '다음 등급까지')}>
      <div className={`h-full rounded-full ${TIER_TONES[tier.icon].bar}`} style={{ width: `${Math.max(4, done * 100)}%` }} /></div>
    <p className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-sm text-on-surface-variant">
      <span>{t(`${data.points.toLocaleString()} points`, `활동 점수 ${data.points.toLocaleString()}점`)}</span>
      <span>{data.next === null ? t('Top level', '최고 등급이에요') : t(`${(data.next - data.points).toLocaleString()} to Lv.${data.level + 1}`, `Lv.${data.level + 1}까지 ${(data.next - data.points).toLocaleString()}점`)}</span></p>
    {open && <LevelGuide owner={owner} onClose={() => setOpen(false)} />}
  </div>;
}

function LevelGuide({ owner, onClose }: { owner: string; onClose: () => void }) {
  const { t, lang } = useUiLanguage();
  const [page, setPage] = useState(1);
  const mine = useQuery({ queryKey: ['teacher-level', owner], queryFn: myLevel });
  const board = useQuery({ queryKey: ['teacher-level-board', page], queryFn: () => levelBoard(page) });
  const data = mine.data;
  return <Modal title={t('Teacher levels', '쌤 등급 안내')} glyph="military_tech" onClose={onClose}>
    <div className="grid gap-5" data-level-guide="">
      <p className="text-sm text-on-surface-variant">{t('Your level grows with what you share, write and teach. There are 20 levels in five names.', '자료를 나누고, 글을 쓰고, 수업을 할수록 등급이 올라요. 다섯 이름에 네 단계씩, 모두 20단계예요.')}</p>
      <section><h3 className="mb-2 font-bold">{t('How points are earned', '점수는 이렇게 쌓여요')}</h3>
        <ul className="grid gap-1.5">{LEVEL_RULES.map(rule => <li key={rule.key} className="flex items-center gap-2 rounded-lg bg-surface-container-low px-3 py-2 text-sm">
          <Glyph name={rule.icon} className="text-primary" /><span className="min-w-0 flex-1">{t(rule.en, rule.ko)}</span>
          {data && <span className="shrink-0 text-on-surface-variant">{t(`${data.counts[rule.key]} so far`, `지금까지 ${data.counts[rule.key].toLocaleString()}번`)}</span>}
          <b className="w-12 shrink-0 text-right text-primary">+{rule.points}</b></li>)}</ul>
      </section>
      <section><h3 className="mb-2 font-bold">{t('The 20 levels', '20단계')}</h3>
        <ol className="grid gap-2">{LEVEL_TIERS.map((tier, index) => <li key={tier.ko} className="flex items-center gap-2">
          <span className={`flex w-24 shrink-0 items-center gap-1 rounded-lg px-2 py-2 text-sm font-bold ${TIER_TONES[tier.icon].tone}`}><Glyph name={tier.icon} className="!text-[18px]" />{t(tier.en, tier.ko)}</span>
          <span className="grid min-w-0 flex-1 grid-cols-4 gap-1">{[1, 2, 3, 4].map(step => { const level = index * 4 + step, here = data?.level === level;
            return <span key={step} aria-current={here ? 'true' : undefined} className={`rounded-lg border px-1 py-1 text-center text-xs leading-tight ${here ? 'border-primary bg-primary font-bold text-on-primary' : 'border-outline-variant/50 bg-white'}`}>
              <b className="block" translate="no">Lv.{level}</b><span className={here ? '' : 'text-on-surface-variant'}>{(data?.steps[level - 1] ?? 0).toLocaleString()}{t('+', '점~')}</span></span>; })}</span>
        </li>)}</ol>
      </section>
      <section><h3 className="mb-2 font-bold">{t('Most active teachers', '활동 많은 쌤')} {data && <span className="text-sm font-normal text-on-surface-variant">· {t(`you are #${data.rank}`, `나는 ${data.rank.toLocaleString()}위`)}</span>}</h3>
        {board.isPending ? <p className="text-sm text-on-surface-variant">{t('Loading…', '불러오는 중…')}</p>
          : board.isError ? <button className={plain} onClick={() => void board.refetch()}><Glyph name="refresh" />{t('Try again', '다시 불러오기')}</button>
          : !board.data.rows.length ? <p className="rounded-lg bg-surface-container-low p-3 text-sm text-on-surface-variant">{t('No one has points yet. Be the first.', '아직 점수를 쌓은 쌤이 없어요. 첫 번째가 되어 보세요.')}</p>
          : <ol className="grid gap-1">{board.data.rows.map(row => <li key={row.id} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${row.own ? 'bg-primary/10' : 'bg-surface-container-low'}`}>
            <b className="w-7 shrink-0 text-center">{row.place}</b><span translate="no" className="min-w-0 flex-1 truncate font-semibold">{lang === 'ko' ? teacherNickname(row.name) : row.name}</span>
            <LevelBadge level={row.level} full /><span className="w-16 shrink-0 text-right text-on-surface-variant">{row.points.toLocaleString()}{t(' pts', '점')}</span></li>)}</ol>}
        {board.data && board.data.total > 10 && <ListPager page={page} count={board.data.rows.length} size={10} total={board.data.total} loading={board.isFetching} onPage={setPage} />}
      </section>
    </div>
  </Modal>;
}
