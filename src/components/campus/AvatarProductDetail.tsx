'use client';
import { UiCopy } from '@/lib/i18n/UiCopy';

import type { ReactNode } from 'react';
import type { AvatarProduct } from '@/lib/campus/avatar-wardrobe';
import { Turntable } from './AvatarWardrobe';
import styles from './AvatarShop.module.css';

const includedNames: Record<string, string> = {
  'hair/curtains': '꿀빛 물결 앞머리',
  'hat/beret': '황동 매듭 핀 베레모',
  'top/daisy': '버터색 데이지 가디건',
  'bottom/skirt': '세이지색 주름치마',
  'shoes/loafers': '갈색 로퍼',
  'accessory/satchel': '소풍 크로스백',
};

export function AvatarProductDetail({product, children}: {product: AvatarProduct; children?: ReactNode}) {
  return <UiCopy><section className={styles.detail} data-product-version={product.versionId} aria-label="상품 상세">
    <div className={styles.turntable}><Turntable look={product.baseLook} productDetail /></div>
    <div className={styles.description}>
      <h2>{product.name}</h2>
      <p>분수 앞에서 눈이 마주치면 켄이 먼저 웃으며 손을 흔들어요. 소풍 가방은 인사가 끝난 뒤에야 살짝 멈춥니다.</p>
      <h3>포함 구성품</h3>
      <ul>{product.included.map(part => {
        const key = part.slot + '/' + part.value;
        return <li key={key}>{includedNames[key] ?? part.value}</li>;
      })}</ul>
      {children}
    </div>
  </section></UiCopy>;
}
