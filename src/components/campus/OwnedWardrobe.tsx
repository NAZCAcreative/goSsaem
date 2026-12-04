'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useUiLanguage } from '@/lib/i18n/language';

import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import Link from 'next/link';
import { AVATAR_SHOP_OPEN } from '@/lib/school-flags';
import { saveWardrobe } from '@/app/(main)/student/profile/avatar/actions';
import type { AvatarWardrobeState } from '@/lib/campus/avatar-wardrobe';
import { avatarChoices, type AvatarLook } from '@/lib/campus/plaza-avatar';
import { AvatarEditor } from './AvatarWardrobe';
import { AvatarSprite } from './PlazaAvatar';
import styles from './AvatarSettingsCard.module.css';

export async function readWardrobe(signal?: AbortSignal): Promise<AvatarWardrobeState> {
  const response = await fetch('/api/campus/avatar?view=wardrobe', { cache: 'no-store', signal });
  if (!response.ok) throw new Error('옷장을 불러오지 못했어요.');
  const state: AvatarWardrobeState = await response.json();
  return { ...state, versions: state.versions ?? { [state.product.versionId]: state.product } };
}

type Selection = { id: string | null; look: AvatarLook };
function ownedChoices(state: AvatarWardrobeState, id: string | null) {
  if (!id) return undefined;
  const instance = state.instances.find(item => item.id === id);
  const base = instance && state.versions[instance.productVersionId]?.baseLook;
  if (!base) return { model: [] };
  return Object.fromEntries(Object.keys(avatarChoices).map(key => {
    const slot = key as keyof AvatarLook;
    if (slot === 'model') return [slot, [base.model]];
    return [slot, [base[slot], ...state.items.filter(item => item.slot === slot).map(item => item.value)]];
  }));
}

export function OwnedWardrobe({ owner, onClose, onBusy, onPreview, online = true }: {
  owner: string; onClose: (saved: boolean) => void; onBusy?: (busy: boolean) => void; onPreview?: (look: AvatarLook) => void; online?: boolean;
}) {
  const { lang } = useUiLanguage();
  const [state, setState] = useState<AvatarWardrobeState>();
  const [draft, setDraft] = useState<Selection>();
  const [retry, setRetry] = useState<Selection>();
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    const abort = new AbortController();
    readWardrobe(abort.signal).then(next => {
      if (abort.signal.aborted) return;
      setState(next);
      setDraft({ id: next.equippedId, look: next.look });
      setError('');
    }).catch(() => { if (!abort.signal.aborted) setError('옷장을 불러오지 못했어요.'); });
    return () => abort.abort();
  }, [reload, owner]);

  async function save(selection: Selection) {
    if (lock.current || !state) return;
    lock.current = true;
    setSaving(true);
    onBusy?.(true);
    setError('');
    try {
      if (!await saveWardrobe(owner, selection.look, selection.id)) throw new Error('저장 실패');
      onClose(true);
    } catch {
      const latest = await readWardrobe().catch(() => state);
      const available = !selection.id || latest.instances.some(item => item.id === selection.id && !item.listed);
      setState(latest);
      setDraft({ id: latest.equippedId, look: latest.look });
      onPreview?.(latest.look);
      setRetry(available ? selection : undefined);
      setError(available ? '저장하지 못했어요. 마지막으로 저장한 차림을 표시합니다.' : '판매되었거나 판매 중인 아바타예요. 현재 착장을 불러왔습니다.');
    } finally {
      lock.current = false;
      setSaving(false);
      onBusy?.(false);
    }
  }
  if (!state || !draft) return <UiCopy><div className={styles.load} role="status">{error || '옷장을 여는 중…'}
    {error && <button onClick={() => setReload(value => value + 1)}>다시 시도</button>}</div></UiCopy>;

  function change(next: Selection) { setDraft(next); onPreview?.(next.look); setError(''); setRetry(undefined); }
  return <UiCopy><div className={styles.fitting} data-wardrobe-instance={draft.id ?? 'starter'} data-equipped-id={state.equippedId ?? 'starter'}>
    <div className={styles.inventoryBar}>
      <label>내 옷장 <select aria-label="소유 아바타" disabled={saving} value={draft.id ?? ''} onChange={event => {
        const selected = state.instances.find(item => item.id === event.target.value);
        change({ id: selected?.id ?? null, look: selected?.look ?? state.starterLook });
      }}>
        <option value="">기본 아바타</option>
        {state.instances.map(item => <option key={item.id} value={item.id} disabled={item.listed || !state.versions[item.productVersionId]}>
          {state.versions[item.productVersionId]?.name ?? item.productVersionId} · {item.id.slice(0, 8)}{item.listed ? ' (판매 중)' : ''}
        </option>)}
      </select></label>
      {AVATAR_SHOP_OPEN && <span>{state.balance.toLocaleString(lang)} 코인</span>}
      {AVATAR_SHOP_OPEN && <Link href="/student/profile/avatar/shop" prefetch={false} className={styles.shopCard} data-product-version={state.product.versionId}>
        <span aria-hidden="true"><AvatarSprite look={state.product.baseLook} resolution={64} /></span>
        <strong>상점 · {state.product.name}<small>{state.product.price} 코인</small></strong>
      </Link>}
    </div>
    <div className={styles.editor}><AvatarEditor key={draft.id ?? 'starter'} draft={draft.look}
      allowed={ownedChoices(state, draft.id)} disabled={saving} onChange={look => change({ id: draft.id, look })} /></div>
    <footer className={styles.fittingActions}>
      <p role={error ? 'alert' : 'status'}>{error || (online ? '저장하면 광장의 친구들에게도 보여요.' : '광장에 연결하면 저장할 수 있어요.')}</p>
      {retry && <button disabled={saving || !online} type="button" onClick={() => void save(retry)}>다시 시도</button>}
      <button disabled={saving} data-avatar-cancel="" type="button" onClick={() => onClose(false)}>취소</button>
      <button disabled={saving || !online} data-avatar-save="" type="button" onClick={() => void save(draft)}>
        <Check size={16} />{saving ? '저장 중…' : '저장하고 입기'}
      </button>
    </footer>
  </div></UiCopy>;
}
