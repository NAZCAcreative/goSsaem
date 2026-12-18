/** What a refused request is told to the person, cause by cause, instead of the database's own words. */
type Refusal = { message?: string; code?: string } | null | undefined;

export const RESTRICTED = '이용이 제한된 계정이에요. 알림함의 안내를 확인하거나 고객센터로 문의해 주세요.';

/** The first matching cause's sentence; an account under restriction is always named; otherwise the fallback. */
export function explain(error: Refusal, causes: [RegExp | string, string][], fallback: string): string {
  const text = error?.message ?? '', code = error?.code ?? '';
  if (/Account restricted/i.test(text)) return RESTRICTED;
  for (const [cause, sentence] of causes) if (typeof cause === 'string' ? code === cause : cause.test(text)) return sentence;
  return fallback;
}
