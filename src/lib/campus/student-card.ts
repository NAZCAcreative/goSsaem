import { createClient } from '@/lib/supabase/client';

/** What a student loves about Korea. The keys are stored; the database accepts only these. */
export const CARD_INTERESTS = [
  { key: 'kpop', icon: '🎤', en: 'K-pop', ko: '케이팝' }, { key: 'kdrama', icon: '📺', en: 'K-dramas', ko: '드라마' },
  { key: 'kmovie', icon: '🎬', en: 'Korean films', ko: '영화' }, { key: 'webtoon', icon: '📱', en: 'Webtoons', ko: '웹툰' },
  { key: 'variety', icon: '😂', en: 'Variety shows', ko: '예능' }, { key: 'kfood', icon: '🍚', en: 'Korean food', ko: '한식' },
  { key: 'streetfood', icon: '🍢', en: 'Street food', ko: '길거리 음식' }, { key: 'kbbq', icon: '🥩', en: 'Korean BBQ', ko: '고기 구이' },
  { key: 'cafe', icon: '☕', en: 'Cafés', ko: '카페' }, { key: 'kbeauty', icon: '💄', en: 'K-beauty', ko: '뷰티' },
  { key: 'kfashion', icon: '👗', en: 'K-fashion', ko: '패션' }, { key: 'hanbok', icon: '👘', en: 'Hanbok', ko: '한복' },
  { key: 'hangul', icon: '🔤', en: 'Hangul', ko: '한글' }, { key: 'calligraphy', icon: '🖌️', en: 'Calligraphy', ko: '캘리그라피' },
  { key: 'history', icon: '📜', en: 'History', ko: '역사' }, { key: 'palace', icon: '🏯', en: 'Palaces', ko: '궁궐' },
  { key: 'templestay', icon: '🛕', en: 'Temple stays', ko: '템플스테이' }, { key: 'travel', icon: '🧳', en: 'Travel', ko: '여행' },
  { key: 'seoul', icon: '🌆', en: 'Seoul', ko: '서울' }, { key: 'busan', icon: '🌊', en: 'Busan', ko: '부산' },
  { key: 'jeju', icon: '🍊', en: 'Jeju', ko: '제주' }, { key: 'hiking', icon: '⛰️', en: 'Hiking', ko: '등산' },
  { key: 'blossom', icon: '🌸', en: 'Cherry blossoms', ko: '벚꽃' }, { key: 'noraebang', icon: '🎶', en: 'Noraebang', ko: '노래방' },
  { key: 'taekwondo', icon: '🥋', en: 'Taekwondo', ko: '태권도' }, { key: 'esports', icon: '🎮', en: 'E-sports', ko: 'e스포츠' },
  { key: 'topik', icon: '📝', en: 'TOPIK', ko: '토픽' }, { key: 'study', icon: '🎓', en: 'Studying in Korea', ko: '한국 유학' },
  { key: 'work', icon: '💼', en: 'Working in Korea', ko: '한국 취업' }, { key: 'friends', icon: '🤝', en: 'Korean friends', ko: '한국 친구' },
] as const;
export const CARD_THEMES = [
  { key: 'blossom', en: 'Cherry blossom', ko: '벚꽃' }, { key: 'hanbok', en: 'Jade hanbok', ko: '옥색 한복' },
  { key: 'palace', en: 'Palace colours', ko: '단청' }, { key: 'seoul', en: 'Seoul night', ko: '서울의 밤' },
  { key: 'jeju', en: 'Jeju sea', ko: '제주 바다' }, { key: 'maple', en: 'Autumn maple', ko: '단풍' },
] as const;
export type CardTheme = (typeof CARD_THEMES)[number]['key'];
export const CARD_LIMITS = { nickname: 16, intro: 120, word: 16, interests: 6 };

export type StudentCard = { nickname: string; intro: string; favoriteWord: string; interests: string[]; theme: CardTheme; isPublic: boolean };
export type CardFacts = { joined: string | null; level: string | null };
export const emptyCard: StudentCard = { nickname: '', intro: '', favoriteWord: '', interests: [], theme: 'blossom', isPublic: true };

/** A number for the student ID: the year they joined and six characters of their id. Not a secret, not a login. */
export function studentNumber(id: string, joined: string | null) {
  return (joined ? joined.slice(0, 4) : '----') + '-' + id.replace(/-/g, '').slice(0, 6).toUpperCase();
}

/** `card` is null when the student has no card yet, or keeps it private from the reader. */
export async function loadStudentCard(studentId: string): Promise<{ card: StudentCard | null; facts: CardFacts }> {
  const db = createClient();
  const [row, facts] = await Promise.all([
    db.from('student_cards').select('nickname, intro, favorite_word, interests, theme, is_public').eq('student_id', studentId).maybeSingle(),
    db.rpc('student_card_facts', { p_student: studentId }),
  ]);
  if (row.error) throw row.error;
  const fact = Array.isArray(facts.data) ? facts.data[0] : null, data = row.data;
  return {
    card: data && {
      nickname: data.nickname ?? '', intro: data.intro, favoriteWord: data.favorite_word, interests: data.interests,
      theme: CARD_THEMES.find(theme => theme.key === data.theme)?.key ?? 'blossom', isPublic: data.is_public,
    },
    facts: { joined: fact?.joined ?? null, level: fact?.korean_level ?? null },
  };
}

export async function saveStudentCard(studentId: string, card: StudentCard) {
  const nickname = card.nickname.trim();
  const { error } = await createClient().from('student_cards').upsert({
    student_id: studentId, nickname: nickname || null, intro: card.intro.trim(), favorite_word: card.favoriteWord.trim(),
    interests: card.interests.slice(0, CARD_LIMITS.interests), theme: card.theme, is_public: card.isPublic, updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}
