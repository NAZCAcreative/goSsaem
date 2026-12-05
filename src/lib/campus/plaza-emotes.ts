/**
 * Korean expressions a student can say in the plaza with one tap: the character moves and the words appear above it.
 * `say` is how it sounds; `use` is when people say it (the English wording comes from the UI catalogue).
 */
export type PlazaEmote = { text: string; say: string; use: string; motion: 'wave' | 'bow' | 'dance' | null };

export const plazaEmotes: readonly PlazaEmote[] = [
  { text: '안녕!', say: 'annyeong', use: '친구에게 건네는 인사', motion: 'wave' },
  { text: '화이팅!', say: 'hwaiting', use: '힘내라고 응원할 때', motion: 'wave' },
  { text: '대박!', say: 'daebak', use: '놀랍고 멋질 때', motion: 'dance' },
  { text: '감사합니다', say: 'gamsahamnida', use: '고마울 때', motion: 'bow' },
  { text: '죄송해요', say: 'joesonghaeyo', use: '미안할 때', motion: 'bow' },
  { text: '헐', say: 'heol', use: '놀라거나 어이없을 때', motion: null },
  { text: 'ㅋㅋㅋ', say: 'kkk', use: '웃길 때', motion: 'dance' },
  { text: '잘 가요!', say: 'jal gayo', use: '헤어질 때 인사', motion: 'wave' },
];
