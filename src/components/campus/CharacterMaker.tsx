'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Dices, ExternalLink } from 'lucide-react';
import { saveCharacter } from '@/app/(main)/student/profile/avatar/actions';
import { ProfileFlag } from '@/components/shared/ProfileFlag';
import { offeredBodies, shownBody, useAvatarBuilds } from '@/lib/campus/avatar-builds';
import { defaultCharacterLook, randomCharacterLook, readCharacterLook, signaturePalette, withGender, type CharacterLook } from '@/lib/campus/character-look';
import { CHARACTER_OPTIONS } from '@/lib/campus/character3d/options';
import { announceCharacterChange } from '@/lib/campus/character-signal';
import { bagPreviewYaw, type PortraitView } from '@/lib/campus/character-stage';
import { useUiLanguage } from '@/lib/i18n/language';
import type { SchoolStudent } from '@/lib/school-identity';
import { characterLabels } from './character-labels';
import { CharacterPortrait, CharacterStage } from './CharacterView';
import css from './CharacterMaker.module.css';

type Part = keyof Omit<CharacterLook, 'v'>;
/** The builds on offer: each height in the standard frame and in the slim one. */
const koreanStyles = [
  { outfit: 'dobok', hat: null, hair: 'short' }, { outfit: 'saekdongChima', hat: null, hair: 'braids' },
  { outfit: 'saekdongBaji', hat: null, hair: 'sidePart' }, { outfit: 'pungmul', hat: 'sangmo', hair: 'short' },
  { outfit: 'haenyeo', hat: 'mulsugeon', hair: 'bob' }, { outfit: 'chwita', hat: 'chorip', hair: 'short' },
  { outfit: 'seungmu', hat: 'gokkal', hair: 'bob' },
] as const;
const roleStyles = [
  { outfit: 'apothecary', hat: null, hair: 'braids' }, { outfit: 'banquetGisaeng', hat: 'hwagwan', hair: 'braids' },
  { outfit: 'courtConductor', hat: 'bokdu', hair: 'short' }, { outfit: 'courtMudong', hat: null, hair: 'bun' },
  { outfit: 'villageTutor', hat: 'gat', hair: 'bun' }, { outfit: 'packMerchant', hat: 'strawHat', hair: 'short' },
  { outfit: 'needleworker', hat: null, hair: 'bun' }, { outfit: 'courtPainter', hat: 'gat', hair: 'sidePart' },
  { outfit: 'tavernKeeper', hat: null, hair: 'braids' }, { outfit: 'porcelainPotter', hat: null, hair: 'short' },
] as const;
type Group = { part: Part; title: string } & ({ names: readonly string[]; none?: boolean; view: PortraitView } | { tones: readonly (string | readonly string[])[] });

/**
 * Where a student builds their own character: body, hair, face, clothes and extras, with a live preview.
 * With `onClose` it is a panel inside another screen (the campus sheet) and closes itself instead of leaving the page.
 */
export function CharacterMaker({ student, onClose, onBusy }: { student: SchoolStudent; onClose?: () => void; onBusy?: (busy: boolean) => void }) {
  const { t } = useUiLanguage(), router = useRouter(), queries = useQueryClient();
  const labels = useMemo(() => characterLabels(t), [t]);
  const [look, setLook] = useState<CharacterLook>();
  const [tab, setTab] = useState(0);
  const [motion, setMotion] = useState('idle');
  const [state, setState] = useState<'idle' | 'saving' | 'failed' | 'unread'>('idle');
  const lock = useRef(false);

  useEffect(() => {
    const abort = new AbortController();
    fetch('/api/campus/avatar?view=character', { cache: 'no-store', signal: abort.signal })
      .then(response => response.ok ? response.json() : Promise.reject(new Error('unread')))
      .then(saved => setLook(readCharacterLook(saved) ?? defaultCharacterLook()))
      .catch(() => { if (!abort.signal.aborted) { setLook(defaultCharacterLook()); setState('unread'); } });
    return () => abort.abort();
  }, [student.id]);

  const o = CHARACTER_OPTIONS;
  // Only the builds an admin has opened are offered; a closed one someone chose earlier stays saved and is shown slim.
  useAvatarBuilds();
  const builds = offeredBodies().flatMap(body => [body + '/m', body + '/f']);
  // Every part is a menu of its own, so nothing is tucked inside another.
  const groups: Group[] = [
    { part: 'body', title: t('Build', '체형'), names: builds, view: 'full' },
    { part: 'skin', title: t('Skin', '피부색'), tones: o.skin }, { part: 'face', title: t('Face shape', '얼굴형'), names: o.face, view: 'bust' },
    { part: 'eyes', title: t('Eyes', '눈'), names: o.eyes, view: 'face' }, { part: 'eyeColor', title: t('Eye colour', '눈동자 색'), tones: o.eyeColor },
    { part: 'brows', title: t('Eyebrows', '눈썹'), names: o.brows, view: 'face' },
    { part: 'hair', title: t('Hairstyle', '머리 모양'), names: o.hair, view: 'bust' }, { part: 'hairColor', title: t('Hair colour', '머리색'), tones: o.hairColor },
    { part: 'outfit', title: t('Outfit', '옷'), names: o.outfit, view: 'full' }, { part: 'palette', title: t('Outfit colours', '옷 색'), tones: o.palette },
    { part: 'hat', title: t('Hat', '모자'), names: o.hat, none: true, view: 'bust' }, { part: 'glasses', title: t('Glasses', '안경'), names: o.glasses, none: true, view: 'face' },
    { part: 'bag', title: t('Bag', '가방'), names: o.bag, none: true, view: 'bag' },
  ];
  const tabs = groups.map(group => ({ title: group.title, groups: [group] }));
  const collection = tab === -2 ? koreanStyles : roleStyles;
  const styles = tab < 0 ? collection.map(role => ({ name: labels.outfit[role.outfit], parts: { ...role, hairColor: 1, bag: null } })) : [
    { name: labels.outfit.lotusHwarot, parts: { outfit: 'lotusHwarot', hat: 'jokduri', hair: 'braids', hairColor: 1 } },
    { name: labels.outfit.jadeDangui, parts: { outfit: 'jadeDangui', hat: null, hair: 'bun', hairColor: 0 } },
    { name: labels.outfit.craneDallyeong, parts: { outfit: 'craneDallyeong', hat: 'samo', hair: 'comma', hairColor: 1 } },
    { name: t('Garden knit', '정원 니트'), parts: { outfit: 'cardigan', hat: 'beret', hair: 'bob', hairColor: 1 } },
    { name: t('Snowflower dress', '눈꽃 드레스'), parts: { outfit: 'dress', hat: 'ribbon', hair: 'bob', hairColor: 4 } },
  ];
  const motions: [string, string][] = [['idle', t('Stand', '서기')], ['wave', t('Wave', '인사')], ['walk', t('Walk', '걷기')], ['dance', t('Dance', '춤')], ['groove', t('Groove', '그루브')], ['bow', t('Bow', '절')]];

  const Frame = onClose ? 'div' : 'main', frame = onClose ? css.embedded : css.page;
  if (!look) return <Frame className={frame}><p className={css.note} role="status">{t('Opening your character…', '캐릭터를 불러오는 중…')}</p></Frame>;

  // A build sets the height and the frame together. A costume starts in the colours it is known for; the colour sets below it can then change them.
  const chosen = (part: Part) => part === 'body' ? shownBody(look.body) + '/' + look.gender : look[part];
  const applied = (part: Part, value: string | number | null): CharacterLook => {
    if (part === 'body') { const [body, gender] = String(value).split('/') as [CharacterLook['body'], CharacterLook['gender']]; return withGender({ ...look, body }, gender); }
    const known = part === 'outfit' && typeof value === 'string' ? signaturePalette(value) : undefined;
    return { ...look, [part]: value, ...(known !== undefined && { palette: known }) };
  };
  const change = (part: Part, value: string | number | null) => {
    setLook(applied(part, value));
    if (state === 'failed') setState('idle');
  };
  // Each choice shows the character as it would look with it. A bag is on the back, so that picture is not of the front.
  const choice = (group: Extract<Group, { names: unknown }>, value: string | null, name: string) =>
    <button key={value ?? ''} type="button" aria-pressed={chosen(group.part) === value} data-part={group.part} data-value={value ?? ''} onClick={() => change(group.part, value)}>
      <span className={css.thumb} data-view={group.view}><CharacterPortrait look={applied(group.part, value)} view={group.view} /></span>
      <span>{name}</span>
    </button>;
  async function save() {
    if (lock.current || !look) return;
    lock.current = true; setState('saving'); onBusy?.(true);
    try {
      if (!await saveCharacter(student.id, look)) throw new Error('refused');
      const queryKey = ['campus-character', student.id];
      await queries.cancelQueries({ queryKey, exact: true });
      queries.setQueryData(queryKey, look);
      // Everyone nearby redraws this student now instead of at their next lookup.
      void announceCharacterChange(student.id);
      if (onClose) onClose(); else router.push('/account');
    } catch { setState('failed'); } finally { lock.current = false; onBusy?.(false); }
  }
  const status = state === 'failed' ? t('Could not save. Please try again.', '저장하지 못했어요. 다시 시도해 주세요.')
    : state === 'unread' ? t('Could not load your saved character, so this starts from the basic one.', '저장된 캐릭터를 불러오지 못해 기본 캐릭터로 시작합니다.')
    : t('Drag the character to turn it around.', '캐릭터를 끌어서 돌려볼 수 있어요.');

  return <Frame className={frame} aria-labelledby={onClose ? undefined : 'character-title'} data-character-maker="">
    {!onClose && <Link href="/account" className={css.back}><ArrowLeft size={16} />{t('Settings', '설정')}</Link>}
    {!onClose && <div className={css.heading}>
      <h1 id="character-title">{t('My character', '내 캐릭터')}</h1>
      <div className={css.name}><strong translate="no">{student.name}</strong><ProfileFlag flag={student.displayFlag} /></div>
    </div>}
    <div className={css.maker}>
      <section className={css.preview} aria-label={t('Preview', '미리보기')}>
        <div className={css.studio}><CharacterStage look={look} motion={motion} previewYaw={groups[tab - 1]?.part === 'bag' ? bagPreviewYaw(look.bag) : undefined} /></div>
        <div className={css.motions} role="group" aria-label={t('Motion', '동작')}>
          {motions.map(([id, name]) => <button key={id} type="button" aria-pressed={motion === id} onClick={() => setMotion(id)}>{name}</button>)}
        </div>
        <a className={css.compare} href={'/dev/avatar-gpt/index.html?mode=merged&look=' + encodeURIComponent(JSON.stringify(look))}
          target="_blank" rel="noopener noreferrer">
          {t('Compare avatar versions', '캐릭터 버전 비교')}<ExternalLink size={14} aria-hidden="true" />
        </a>
      </section>
      <section className={css.parts} aria-label={t('Parts', '꾸미기')}>
        <div className={css.tabs} role="tablist">
          <button type="button" role="tab" aria-selected={tab === 0} onClick={() => setTab(0)}>{t('Looks', '코디')}</button>
          <button type="button" role="tab" aria-selected={tab === -2} onClick={() => setTab(-2)}>{t('Korean attire', '한국 대표 의상')}</button>
          <button type="button" role="tab" aria-selected={tab === -1} onClick={() => setTab(-1)}>{t('Hanbok by role', '역할 한복')}</button>
          {tabs.map((item, index) => <button key={item.title} type="button" role="tab" aria-selected={tab === index + 1} onClick={() => setTab(index + 1)}>{item.title}</button>)}
          <button type="button" className={css.random} onClick={() => setLook(randomCharacterLook({ body: look.body, gender: look.gender }))}><Dices size={16} />{t('Surprise me', '랜덤')}</button>
        </div>
        <div className={css.groups} role="tabpanel">
          {tab <= 0 && <div className={css.names + ' ' + css.styles}>{styles.map(({ name, parts }) => {
            const styled = { ...applied('outfit', parts.outfit), ...parts };
            const selected = look.outfit === parts.outfit && look.hat === parts.hat && look.hair === parts.hair &&
              look.hairColor === parts.hairColor && look.palette === styled.palette && look.bag === styled.bag;
            return <button type="button" key={parts.outfit} aria-pressed={selected} onClick={() => {
              setLook(styled);
              if (state === 'failed') setState('idle');
            }}>
              <span className={css.thumb} data-view="full"><CharacterPortrait look={styled} view="full" /></span><span>{name}</span>
            </button>;
          })}</div>}
          {tabs[tab - 1]?.groups.map(group => <fieldset key={group.part} className={css.group}>
            <legend>{group.title}</legend>
            {'tones' in group
              ? <div className={css.tones}>{group.tones.map((tone, index) => <button key={index} type="button" aria-pressed={look[group.part] === index}
                  aria-label={group.title + ' ' + (index + 1)} data-part={group.part} data-value={index} onClick={() => change(group.part, index)}
                  style={{ background: typeof tone === 'string' ? tone : 'conic-gradient(' + tone[0] + ' 0 34%, ' + tone[1] + ' 0 67%, ' + tone[2] + ' 0)' }} />)}</div>
              : <div className={css.names}>
                {group.none && choice(group, null, t('None', '없음'))}
                {group.names.map(name => choice(group, name, labels[group.part]?.[name] ?? name))}
              </div>}
          </fieldset>)}
        </div>
      </section>
    </div>
    <footer className={css.actions}>
      <p role={state === 'failed' ? 'alert' : 'status'} data-failed={state === 'failed' || undefined}>{status}</p>
      <button type="button" disabled={state === 'saving'} onClick={() => onClose ? onClose() : router.push('/account')}>{t('Cancel', '취소')}</button>
      <button type="button" className={css.save} disabled={state === 'saving'} data-character-save="" onClick={() => void save()}>
        <Check size={16} />{state === 'saving' ? t('Saving…', '저장 중…') : t('Save', '저장')}
      </button>
    </footer>
  </Frame>;
}
