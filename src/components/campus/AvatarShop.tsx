'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import { useUiLanguage } from '@/lib/i18n/language';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Coins } from 'lucide-react';
import type { AvatarMarket, AvatarWardrobeState, TradeIntent } from '@/lib/campus/avatar-wardrobe';
import { AvatarSprite } from './PlazaAvatar';
import { AvatarProductDetail } from './AvatarProductDetail';
import { readWardrobe } from './OwnedWardrobe';
import styles from './AvatarShop.module.css';

const tabs = ['공식 상점', '학생 장터', '판매 등록'] as const;
type ShopTab = (typeof tabs)[number];
type ShopData = { wardrobe: AvatarWardrobeState; market: AvatarMarket };

export function AvatarShop({ owner }: { owner: string }) {
  const { lang, t } = useUiLanguage();
  const [data, setData] = useState<ShopData>();
  const [tab, setTab] = useState<ShopTab>('공식 상점');
  const [instanceId, setInstanceId] = useState('');
  const [listingId, setListingId] = useState('');
  const [price, setPrice] = useState('120');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [purchased, setPurchased] = useState(false);
  const locked = useRef(false);
  const epoch = useRef(0);
  const requests = useRef(new Map<string,string>());
  const refresh = useCallback(async () => {
    const revision = ++epoch.current;
    try {
      const [wardrobe, response] = await Promise.all([readWardrobe(), fetch('/api/campus/market', { cache: 'no-store' })]);
      if (!response.ok) throw new Error();
      const market: AvatarMarket = await response.json();
      if (revision === epoch.current) setData({ wardrobe, market });
    } catch {
      if (revision === epoch.current) setError('최신 장터 정보를 불러오지 못했어요.');
    }
  }, []);
  useEffect(() => {
    void refresh();
    const visible = () => { if (!document.hidden && !locked.current) void refresh(); };
    document.addEventListener('visibilitychange', visible);
    return () => document.removeEventListener('visibilitychange', visible);
  }, [refresh]);

  async function trade(intent: TradeIntent) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setFeedback('');
    setError('');
    const key = JSON.stringify([owner, intent.action, intent.target, intent.price]);
    const storageKey = 'gossaem:pending-trade:' + key;
    let requestId = requests.current.get(key);
    try {
      if (!requestId) {
        try { requestId = sessionStorage.getItem(storageKey) || undefined; } catch { /* Storage may be disabled. */ }
        requestId ??= crypto.randomUUID();
        requests.current.set(key, requestId);
        try { sessionStorage.setItem(storageKey, requestId); } catch { /* Use the in-memory retry key. */ }
      }
      const response = await fetch('/api/campus/market', { method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ ...intent, requestId, expectedOwner:owner }), signal: AbortSignal.timeout(20000) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || '거래 상태를 확인해 주세요.');
      requests.current.delete(key);
      try { sessionStorage.removeItem(storageKey); } catch { /* The committed operation is already complete. */ }
      if (intent.action === 'official') setPurchased(true);
      setFeedback(({ official:'켄을 구입하고 착용했어요.', bag:'개인 가방을 옷장에 넣었어요.', list:'판매 등록을 마쳤어요.',
        buy:'켄을 넘겨받아 상품 미리보기의 차림으로 입었어요.', cancel:'판매를 취소했어요. 옷장에서 다시 입을 수 있어요.' })[intent.action]);
      if (intent.action === 'list') { setListingId(result.listingId); setTab('학생 장터'); }
    } catch (failure) {
      setError(failure instanceof Error && /[가-힣]/.test(failure.message) ? failure.message : '응답을 확인하지 못했어요. 같은 버튼으로 다시 시도해 주세요.');
    } finally {
      await refresh();
      locked.current = false;
      setBusy(false);
    }
  }
  function switchTab(next: ShopTab) {
    setTab(next);
    setFeedback('');
    setError('');
    void refresh();
  }
  const wardrobe = data?.wardrobe, market = data?.market, product = wardrobe?.product;
  const available = wardrobe?.instances.filter(item => item.tradable && !item.listed && wardrobe.versions[item.productVersionId]) ?? [];
  const selected = available.find(item => item.id === instanceId) ?? available[0];
  const listings = market?.listings.filter(item => wardrobe?.versions[item.productVersionId]) ?? [];
  const listing = listings.find(item => item.id === listingId) ?? listings[0];
  const hasBag = wardrobe?.items.some(item => item.slot === 'accessory' && item.value === 'bookbag');
  const coins = (n: number) => n.toLocaleString(lang) + t(' coins', ' 코인');

  return <UiCopy><main className={styles.shop} aria-labelledby="shop-title">
    <Link href="/student/profile/avatar" className={styles.back}><ArrowLeft size={16} />내 옷장</Link>
    <div className={styles.heading}><h1 id="shop-title">캠퍼스 상점</h1>
      {wardrobe && <strong className={styles.line} data-wallet={wardrobe.balance}><Coins size={18} />{coins(wardrobe.balance)}</strong>}</div>
    <nav className={styles.tabs} aria-label="아바타 거래">{tabs.map(item =>
      <button key={item} type="button" disabled={busy} aria-pressed={item === tab} onClick={() => switchTab(item)}>{item}</button>)}</nav>
    {error && <div className={styles.feedback} role="alert">{error}
      <button type="button" disabled={busy} onClick={() => {setError(''); void refresh();}}>새로고침</button></div>}
    {feedback && <p className={styles.feedback} role="status">{feedback}</p>}
    {!data && !error && <p role="status">상점을 여는 중…</p>}
    {wardrobe && market && product && <>
      {tab === '공식 상점' && <>
        <AvatarProductDetail product={product}>
          <div className={styles.line}><strong>{coins(product.price)}</strong>
            {purchased ? <button className={styles.secondary} type="button" onClick={() => setPurchased(false)}>같은 상품 한 개 더 선택</button> :
            <button className={styles.primary} data-trade-action="official" type="button" disabled={busy}
              onClick={() => void trade({ action:'official', target: product.versionId })}>켄 구입하고 입기</button>}</div>
        </AvatarProductDetail>
        <section className={styles.line} aria-label="개인 액세서리">
          <div className={styles.options}><span className={styles.thumb} aria-hidden><AvatarSprite look={{ ...product.baseLook, accessory:'bookbag' }} resolution={112} /></span>
            <div><h3>캐러멜 크로스백</h3><small>내 옷장에 소장하는 개인 가방</small></div></div>
          <button className={styles.secondary} data-trade-action="bag" type="button" disabled={busy || hasBag}
            onClick={() => void trade({ action:'bag',target:'bookbag' })}>{hasBag ? '보유 중' : coins(market.bagPrice) + t(' · Buy bag', ' · 가방 구입')}</button>
        </section>
      </>}
      {tab === '판매 등록' && (selected ? <>
        <div className={styles.options}><label>판매할 아바타 <select value={selected.id} disabled={busy}
          onChange={event => setInstanceId(event.target.value)}>{available.map(item =>
            <option key={item.id} value={item.id}>{wardrobe.versions[item.productVersionId].name} · {item.id.slice(0,8)}</option>)}</select></label></div>
        <div data-sale-preview=""><AvatarProductDetail product={wardrobe.versions[selected.productVersionId]}>
          <p>구매자는 위 기본 구성품을 받습니다. 개인 가방과 별도 구매 의상은 내 옷장에 남습니다.</p>
          {selected.id === wardrobe.equippedId && <p data-sale-equipped="">지금 착용 중입니다. 등록하면 기본 아바타로 갈아입습니다.</p>}
          <label>판매 가격 <input aria-label="판매 가격" type="number" min="1" max="2147483647" step="1" value={price}
            disabled={busy} onChange={event => setPrice(event.target.value)} style={{width:'9em'}} /> 코인</label>
          <div className={styles.line}><small>거래 수수료 0코인</small><button className={styles.primary} disabled={busy || !/^\d+$/.test(price) || +price < 1 || +price > 2147483647}
            data-trade-action="list" onClick={() => void trade({action:'list',target:selected.id,price:Number(price)})}>정가 판매 등록</button></div>
        </AvatarProductDetail></div>
      </> : <p>판매 등록할 수 있는 아바타가 없어요.</p>)}
      {tab === '학생 장터' && (listing ? <>
        <div className={styles.options}>{listings.map(row => <button type="button" className={styles.card} data-listing-id={row.id}
          key={row.id} aria-pressed={row.id === listing.id} onClick={() => setListingId(row.id)} disabled={busy}>
          <span className={styles.thumb}><AvatarSprite look={wardrobe.versions[row.productVersionId].baseLook} resolution={112}/></span>
          <span>{wardrobe.versions[row.productVersionId].name}<br/><small><span translate="no">{row.sellerName}</span> · {coins(row.price)}</small></span></button>)}</div>
        <div data-listing-preview=""><AvatarProductDetail product={wardrobe.versions[listing.productVersionId]}><p><span translate="no">{listing.sellerName}</span>의 매물 · 수수료 0코인</p>
          <div className={styles.line}><strong>{coins(listing.price)}</strong>
            {owner === listing.sellerId ? <button className={styles.secondary} data-trade-action="cancel" disabled={busy}
              onClick={() => void trade({action:'cancel',target:listing.id})}>판매 취소</button> :
              <button className={styles.primary} data-trade-action="buy" disabled={busy}
                onClick={() => void trade({action:'buy',target:listing.id})}>이 켄 구입하고 입기</button>}</div>
        </AvatarProductDetail></div>
      </> : <p>현재 판매 중인 켄이 없어요.</p>)}
      {market.receipts.length > 0 && <details className={styles.history}><summary>내 거래 영수증</summary>
        <ul>{market.receipts.map(row => <li key={row.id}>{row.kind === 'official' ? '공식 상점 · 켄' : row.kind === 'bag' ? '개인 가방' : '학생 간 거래 · 켄'} · {row.sellerId === owner ? '+' : '−'}{coins(row.price)}
          <br/><small>{row.version && <>v{row.version} · </>}{new Date(row.createdAt).toLocaleString(lang)} · {row.id}</small></li>)}</ul></details>}
    </>}
  </main></UiCopy>;
}
