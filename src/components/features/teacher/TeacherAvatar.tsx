'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Dices, X } from 'lucide-react';
import { CharacterPortrait, CharacterStage } from '@/components/campus/CharacterView';
import { characterLabels } from '@/components/campus/character-labels';
import { offeredBodies, shownBody, useAvatarBuilds } from '@/lib/campus/avatar-builds';
import { characterGenders, defaultCharacterLook, readCharacterLook, type CharacterLook } from '@/lib/campus/character-look';
import { CHARACTER_OPTIONS } from '@/lib/campus/character3d/options';
import { teacherEffects, teacherHairstyles, teacherWardrobe, type TeacherOutfit } from '@/lib/campus/teacher-wardrobe';
import maker from '@/components/campus/CharacterMaker.module.css';
import { useUiLanguage } from '@/lib/i18n/language';
import { createClient } from '@/lib/supabase/client';
import { saveTeacherAvatar } from '@/app/(main)/teacher/profile/avatar-actions';

export const startingTeacherLook: CharacterLook = {
  ...defaultCharacterLook(), body: 'idol', hair: 'teacherChignon', hairColor: 1, effect: 'starlight',
  ...costume(teacherWardrobe.find(item => item.id === 'teacherSeodang')!),
};
function costume(item: TeacherOutfit) {
  return { outfit: item.id, palette: item.palette, hat: item.hat, glasses: 'glasses' in item ? item.glasses : null,
    ...('features' in item ? item.features : {}) };
}
const galleries = [
  { id: 'hair', en: 'Hairstyles', ko: '헤어스타일' },
  { id: 'personas', en: 'Teacher personas', ko: '선생님 콘셉트' },
  { id: 'tradition', en: 'Korean tradition', ko: '한국 전통' },
  { id: 'seodang', en: 'Seodang', ko: '서당' },
  { id: 'fantasy', en: 'Fantasy', ko: '판타지' },
  { id: 'class', en: 'Classroom', ko: '일상 수업' },
  { id: 'appearance', en: 'Appearance', ko: '내 모습' },
  { id: 'effects', en: 'Effects', ko: '특수효과' },
] as const;
const shortAndLayeredCuts = [
  'sidePart', 'ivyLeague', 'frenchCrop', 'twoBlock', 'sheerDandy',
  'comma', 'stageSweep', 'leafCut', 'wolf', 'layeredMullet', 'short',
] as const satisfies readonly typeof CHARACTER_OPTIONS.hair[number][];
const classicHairstyles = ['bob', 'bun', 'wave'] as const satisfies readonly typeof CHARACTER_OPTIONS.hair[number][];
const teacherHairIds = teacherHairstyles.map(item => item.id);
const hairColors = [0, 1, 2, 3, 7];
const randomHairstyles: readonly string[] = [...shortAndLayeredCuts, ...classicHairstyles, ...teacherHairIds];
function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}
const secondary = 'min-h-11 rounded-lg border border-outline-variant px-4 text-sm font-semibold';

function ColorChoices({ title, colors, indices, selected, change }: {
  title: string; colors: readonly string[]; indices?: number[]; selected: number; change: (index: number) => void;
}) {
  return <fieldset><legend className="text-sm font-semibold">{title}</legend>
    <div className="mt-1 flex flex-wrap">{(indices ?? colors.map((_, i) => i)).map(index =>
      <button type="button" className="grid h-11 w-11 place-items-center rounded-full" key={index}
        aria-pressed={selected === index} aria-label={title + ' ' + (index + 1)} onClick={() => change(index)}>
        <span className={'h-7 w-7 rounded-full border border-black/15 ' + (selected === index ? 'ring-2 ring-primary ring-offset-2' : '')}
          style={{ backgroundColor: colors[index] }} />
      </button>)}</div></fieldset>;
}

const teacherAvatarKey = (owner: string) => ['teacher-avatar', owner];

export function useTeacherAvatar(owner: string) {
  return useQuery({
    queryKey: teacherAvatarKey(owner),
    queryFn: async () => {
      const { data, error } = await createClient().from('account_preferences').select('character_look').eq('user_id', owner).maybeSingle();
      if (error) throw new Error(error.message);
      return readCharacterLook(data?.character_look, 'teacher');
    },
  });
}

export function TeacherAvatarDialog({ owner, onClose }: { owner: string; onClose: () => void }) {
  const { t } = useUiLanguage();
  const labels = characterLabels(t);
  const hairLabels = { ...labels.hair, ...Object.fromEntries(teacherHairstyles.map(item => [item.id, t(item.en, item.ko)])) };
  const cache = useQueryClient();
  const saved = useTeacherAvatar(owner);
  const dialogRef = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const [draft, setDraft] = useState<CharacterLook | null>(null);
  const [gallery, setGallery] = useState<typeof galleries[number]['id']>('hair');
  const [motion, setMotion] = useState('idle');
  const [previewWithoutHat, setPreviewWithoutHat] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const look = draft ?? saved.data ?? startingTeacherLook;
  const outfit = teacherWardrobe.find(item => item.id === look.outfit)!;
  const appearance = hairLabels[look.hair] + ' · ' + labels.body[shownBody(look.body) + '/' + look.gender];
  const shortCuts = { title: t('Short and layered cuts', '숏컷·가르마·레이어드'), styles: shortAndLayeredCuts };
  const signatureCuts = { title: t('Teacher hairstyles', '선생님 전용 헤어스타일'), styles: teacherHairIds };
  const hairGroups = [
    ...(look.gender === 'm' ? [shortCuts, signatureCuts] : [signatureCuts, shortCuts]),
    { title: t('Classic hairstyles', '기본 헤어스타일'), styles: randomHairstyles.includes(look.hair) ? classicHairstyles : [...classicHairstyles, look.hair] },
  ];
  const uncovered = { ...look, hat: null, effect: undefined };
  const patch = (fields: Partial<CharacterLook>) => {
    setDraft(previous => ({ ...(previous ?? look), ...fields }));
    setSaveFailed(false);
  };
  function randomize() {
    const next = pick(teacherWardrobe.filter(item => item.id !== look.outfit));
    patch({
      hair: pick(randomHairstyles),
      hairColor: pick(hairColors),
      ...costume(next),
      effect: pick([undefined, ...teacherEffects])?.id,
    });
    setGallery(next.group);
  }
  async function save() {
    if (saved.data === undefined || saving) return;
    setSaving(true);
    setSaveFailed(false);
    try {
      if (!await saveTeacherAvatar(owner, look)) throw new Error();
      cache.setQueryData(teacherAvatarKey(owner), look);
      onClose();
    } catch {
      setSaveFailed(true);
      setSaving(false);
    }
  }
  return <dialog ref={dialogRef} aria-labelledby="teacher-avatar-title"
    className="fixed inset-0 m-auto max-h-[94dvh] w-[min(960px,96vw)] max-w-none overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-0 text-on-surface shadow-xl backdrop:bg-black/45"
    onCancel={event => { event.preventDefault(); if (!saving) onClose(); }}>
    <div className="flex max-h-[93dvh] flex-col gap-3 p-3 sm:p-5">
    <div className="flex shrink-0 items-center justify-between gap-4">
      <h2 id="teacher-avatar-title" className="font-headline-md">{t('Create avatar', '아바타 만들기')}</h2>
      <button type="button" aria-label={t('Close', '닫기')} disabled={saving} onClick={onClose}
        className="grid h-11 w-11 place-items-center rounded-full hover:bg-surface-container-low"><X size={22} aria-hidden /></button>
    </div>
    {saved.data === undefined ? saved.isError ? <div><p role="alert">{t('Could not load your avatar.', '아바타를 불러오지 못했어요.')}</p>
      <button className={secondary} onClick={() => void saved.refetch()}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">refresh</span>{t('Try again', '다시 시도')}</button></div>
      : <p role="status">{t('Loading avatar…', '아바타를 불러오는 중…')}</p>
    : <div className={maker.embedded}><div className={maker.maker}>
      <figure className={maker.preview}>
        <div className={maker.studio}><CharacterStage look={gallery === 'hair' && previewWithoutHat ? { ...look, hat: null } : look} motion={motion} /></div>
        <figcaption className="flex flex-wrap items-center justify-between gap-2 bg-white/60 px-3 py-2"><strong>{t(outfit.en, outfit.ko)}</strong>
          <span className="text-xs text-on-surface-variant">{t('Drag to turn', '드래그해서 돌려보기')}</span>
          <span className="w-full text-sm">{appearance}</span></figcaption>
        <div className={maker.motions} role="group" aria-label={t('Preview pose', '미리보기 동작')}>
          {([['idle', t('Stand', '서기')], ['walk', t('Walk', '걷기')], ['wave', t('Wave', '인사')], ['bow', t('Bow', '절')]]).map(([id, label]) =>
            <button type="button" key={id} aria-pressed={motion === id} onClick={() => setMotion(id)}>{label}</button>)}
        </div>
      </figure>
      <fieldset disabled={saving} className={maker.parts}>
        <legend className="sr-only">{t('Customize your avatar', '아바타 꾸미기')}</legend>
        <div className={maker.tabs} role="group" aria-label={t('Collections and appearance', '콘셉트와 외모 선택')}>
          {galleries.map(item => <button type="button" key={item.id} aria-pressed={gallery === item.id}
            onClick={() => setGallery(item.id)}>{t(item.en, item.ko)}</button>)}
          <button type="button" className={maker.random} onClick={randomize}><Dices size={16} aria-hidden />{t('Surprise me', '랜덤')}</button>
        </div>
        <div className={maker.groups}>
        {gallery === 'effects' ? <fieldset className={maker.group}>
          <legend>{t('Teacher effects', '선생님 전용 효과')}</legend>
          <div className={maker.names}>{[{id: undefined, en: 'None', ko: '없음'}, ...teacherEffects].map(item =>
            <button type="button" key={item.id ?? 'none'} data-effect={item.id ?? 'none'} aria-pressed={item.id === look.effect}
              onClick={() => patch({effect:item.id})}>
              <span className={maker.thumb} data-view="full"><CharacterPortrait look={{...look,effect:item.id}} view="full" /></span>
              {t(item.en, item.ko)}
            </button>)}</div>
        </fieldset> : gallery !== 'appearance' && gallery !== 'hair' ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{teacherWardrobe.filter(item => item.group === gallery).map(item =>
          <button type="button" key={item.id} data-outfit={item.id} aria-pressed={item.id === look.outfit}
            onClick={() => patch(costume(item))}
            className={'flex flex-col items-stretch rounded-xl border-2 p-1.5 text-sm font-semibold ' + (item.id === look.outfit ? 'border-primary bg-primary/5' : 'border-outline-variant/35')}>
            <span className={maker.thumb} data-view="full"><CharacterPortrait look={{ ...look, ...costume(item) }} view="full" /></span>
            <span className="block break-keep py-1.5">{t(item.en, item.ko)}</span>
          </button>)}</div> : gallery === 'hair' ? <>
          {look.hat && <label className="mb-2 flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={previewWithoutHat}
            onChange={event => setPreviewWithoutHat(event.target.checked)} />{t('Hide headwear in preview', '미리보기에서 모자 벗기')}</label>}
          {hairGroups.map(group => <fieldset key={group.title} className={maker.group}><legend>{group.title}</legend>
          <div className={maker.names}>{group.styles.map(hair =>
            <button type="button" key={hair} data-hair={hair} aria-pressed={look.hair === hair} onClick={() => patch({hair})}>
              <span className={maker.thumb}><CharacterPortrait look={{...uncovered,hair}} view="hair" /></span><span className="break-keep">{hairLabels[hair]}</span>
            </button>)}</div></fieldset>)}
        <ColorChoices title={t('Hair color', '머리색')} colors={CHARACTER_OPTIONS.hairColor} indices={[...new Set([...hairColors, look.hairColor])]} selected={look.hairColor} change={hairColor => patch({ hairColor })} />
        </> : <>
        <fieldset className={maker.group}><legend>{t('Build', '체형')}</legend>
          <div className={maker.names}>{offeredBodies().flatMap(body => characterGenders.map(gender => {
            const id = body+'/'+gender;
            return <button type="button" key={id} data-build={id} aria-pressed={shownBody(look.body) === body && look.gender === gender}
              onClick={() => patch({body, gender})}>
              <span className={maker.thumb} data-view="full"><CharacterPortrait look={{...uncovered,body,gender}} view="build" /></span>{labels.body[id]}
            </button>;
          }))}</div></fieldset>
        <ColorChoices title={t('Skin tone', '피부색')} colors={CHARACTER_OPTIONS.skin} selected={look.skin} change={skin => patch({ skin })} />
        </>}</div>
      </fieldset>
    </div><div className={maker.actions}>
      {saveFailed && <p data-failed role="alert">{t('Could not save. Your edits are here. Please try again.', '저장하지 못했어요. 선택한 차림으로 다시 시도해 주세요.')}</p>}
      <button disabled={saving} onClick={onClose}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">close</span>{t('Cancel', '취소')}</button>
      <button disabled={saving} className={maker.save} onClick={() => void save()}><span translate="no" aria-hidden="true" className="material-symbols-outlined mr-1.5 align-[-5px] text-[20px]">save</span>{saving ? t('Saving…', '저장 중…') : t('Save avatar', '아바타 저장')}</button>
    </div></div>}
    </div>
  </dialog>;
}
