import { explain } from './errors';
import { createClient } from '@/lib/supabase/client';

export type SettlementAccount = {
  bankName: string;
  accountHolder: string;
  accountNumber: string;
};

export async function getSettlementAccount(teacherId: string): Promise<SettlementAccount | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('settlement_accounts')
    .select('bank_name, account_holder, account_number')
    .eq('teacher_id', teacherId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;
  return { bankName: data.bank_name, accountHolder: data.account_holder, accountNumber: data.account_number };
}

export async function saveSettlementAccount(teacherId: string, account: SettlementAccount): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from('settlement_accounts').upsert({
    teacher_id: teacherId,
    bank_name: account.bankName,
    account_holder: account.accountHolder,
    account_number: account.accountNumber,
  });
  if (error) throw new Error(error.message);
}

export type SettlementRow = {
  id: string;
  periodStart: string;
  periodEnd: string;
  grossAmount: number;
  platformFee: number;
  netAmount: number;
  status: 'pending' | 'paid';
};

export async function listSettlements(teacherId: string, page = 1): Promise<SettlementRow[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('settlements')
    .select('id, period_start, period_end, gross_amount, platform_fee, net_amount, status')
    .eq('teacher_id', teacherId)
    .eq('currency', 'KRW').eq('verified_settlement', true)
    .order('period_start', { ascending: false }).order('id', { ascending: false }).range((page - 1) * 20, page * 20 - 1);

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    periodStart: row.period_start,
    periodEnd: row.period_end,
    grossAmount: row.gross_amount,
    platformFee: row.platform_fee,
    netAmount: row.net_amount,
    status: row.status,
  }));
}

export type WithdrawalRow = {
  id: string;
  amount: number;
  status: 'requested' | 'processing' | 'completed' | 'rejected';
  requestedAt: string;
};

export async function listWithdrawals(teacherId: string, page = 1): Promise<WithdrawalRow[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('withdrawal_requests')
    .select('id, amount, status, requested_at')
    .eq('teacher_id', teacherId)
    .order('requested_at', { ascending: false }).order('id', { ascending: false }).range((page - 1) * 20, page * 20 - 1);

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({ id: row.id, amount: row.amount, status: row.status, requestedAt: row.requested_at }));
}

export type BalanceSummary = {
  totalGross?: number;
  totalFee?: number;
  thisMonthSettled?: number;
  /** The part of the settled total that comes from test payments, while test settlement is on. */
  testSettled?: number;
  /** The platform's fee, in percent. */
  feePercent?: number;
  totalSettled: number;
  totalWithdrawn: number;
  availableBalance: number;
};

export async function getBalanceSummary(teacherId: string): Promise<BalanceSummary> {
  const { data, error } = await createClient().rpc('my_balance');
  if (error) throw new Error(error.message);
  return data as BalanceSummary;
}

export async function requestWithdrawal(teacherId: string, amount: number, requestId: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.rpc('request_withdrawal', { p_amount: amount, p_request_id: requestId });
  if (error) throw new Error(explain(error, [
    [/reconciliation required/, '확인 중인 결제가 있어 지금은 출금할 수 없어요. 확인이 끝나면 다시 신청해 주세요.'],
    [/Insufficient available balance/, '출금 가능 금액이 바뀌었어요. 새로고침한 뒤 다시 신청해 주세요.'],
    [/Settlement account required/, '출금 계좌를 먼저 등록해 주세요.'],
    [/Request ID already used/, '이미 접수된 출금 신청이에요. 출금 내역을 확인해 주세요.'],
  ], '출금 신청을 확인하지 못했습니다. 잔액과 연결 상태를 확인하고 다시 시도해주세요.'));
}
