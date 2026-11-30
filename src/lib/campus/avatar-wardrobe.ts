import type { AvatarLook } from './plaza-avatar';

export type WardrobeItem = { slot: keyof AvatarLook; value: string };
export type AvatarProduct = {
  id: string;
  versionId: string;
  version: number;
  name: string;
  price: number;
  baseLook: AvatarLook;
  included: WardrobeItem[];
  assets: { model: string; texture: string; animation: string; thumbnail: string };
};

export type OwnedAvatar = {
  id: string;
  productVersionId: string;
  issuedAt: string;
  tradable: boolean;
  listed: boolean;
  look: AvatarLook;
};

export type AvatarWardrobeState = {
  equippedId: string | null;
  look: AvatarLook;
  starterLook: AvatarLook;
  updatedAt: string;
  instances: OwnedAvatar[];
  items: WardrobeItem[];
  product: AvatarProduct;
  versions: Record<string, AvatarProduct>;
  balance: number;
};

export const tradeActions = ['official','bag','list','cancel','buy'] as const;
export type AvatarTradeAction = typeof tradeActions[number];
export type TradeIntent = { action: AvatarTradeAction; target: string; price?: number };
export type AvatarTradeResult = { receiptId: string | null; listingId: string | null; instanceId: string | null };
export type AvatarListing = {
  id: string; instanceId: string; productVersionId: string; price: number; sellerId: string; sellerName: string;
};
export type AvatarReceipt = {
  id: string; kind: 'official' | 'bag' | 'resale'; price: number; instanceId: string | null;
  productVersionId: string | null; version: number | null;
  createdAt: string; buyerId: string; sellerId: string | null;
};
export type AvatarMarket = { listings: AvatarListing[]; receipts: AvatarReceipt[]; bagPrice: number };
