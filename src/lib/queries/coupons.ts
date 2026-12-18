import { explain } from './errors';
import { createClient } from '@/lib/supabase/client';

export type MyCouponRow = {
  userCouponId: string;
  title: string;
  discountType: 'fixed' | 'percent';
  discountValue: number;
  minOrderAmount: number;
  expiresAt: string | null;
};

export async function listMyCoupons(userId: string): Promise<MyCouponRow[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('user_coupons')
    .select('id, coupons(title, discount_type, discount_value, min_order_amount, expires_at, is_active)')
    .eq('user_id', userId)
    .eq('status', 'available');

  if (error) throw new Error(error.message);

  return (data ?? [])
    .map((row) => {
      const coupon = Array.isArray(row.coupons) ? row.coupons[0] : row.coupons;
      if (!coupon || !coupon.is_active || (coupon.expires_at && new Date(coupon.expires_at) <= new Date())) return null;
      return {
        userCouponId: row.id,
        title: coupon.title,
        discountType: coupon.discount_type as 'fixed' | 'percent',
        discountValue: coupon.discount_value,
        minOrderAmount: coupon.min_order_amount,
        expiresAt: coupon.expires_at,
      };
    })
    .filter((row): row is MyCouponRow => row !== null);
}

// Codes are not readable from the client; the server matches the code and claims it for auth.uid().
export async function registerCouponByCode(_userId: string, code: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc('register_coupon', { p_code: code.trim() });
  if (error) {
    if (error.code === '23505') throw new Error('이미 등록된 쿠폰입니다');
    if (error.code === '22023') throw new Error('코드가 틀렸거나 사용 기간이 끝난 쿠폰이에요. 코드를 다시 확인해 주세요.');
    throw new Error(explain(error, [[/Login required/, '로그인한 뒤 쿠폰을 등록해 주세요.']], '쿠폰을 등록하지 못했어요. 잠시 후 다시 시도해 주세요.'));
  }
}

export function computeDiscount(coupon: MyCouponRow, amount: number): number {
  if (coupon.expiresAt && new Date(coupon.expiresAt) <= new Date()) return 0;
  if (coupon.discountValue < 0 || (coupon.discountType === 'percent' && coupon.discountValue > 100)) return 0;
  if (amount < coupon.minOrderAmount) return 0;
  if (coupon.discountType === 'fixed') return Math.min(coupon.discountValue, amount);
  return Math.floor((amount * coupon.discountValue) / 100);
}

