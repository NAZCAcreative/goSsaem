// 수업 등록(/teacher/lessons/new/details)과 수업 수정(/teacher/lessons/edit)이 같은 값을 써야
// DB에 저장된 level/category/language가 수정 화면에서도 그대로 선택된 상태로 보인다.
export const LESSON_LEVELS = ['누구나', '입문', '초급', '중급', '고급', '비즈니스'];
// A lesson can be for several levels at once. They are kept in one text, "입문, 초급", in the order of the list they
// were chosen from; "누구나" (everyone) stands alone.
export const EVERY_LEVEL = '누구나';
export const lessonLevels = (kept: string | null | undefined) => (kept ?? '').split(',').map(one => one.trim()).filter(Boolean);
/** The levels after one was pressed: pressed again it is taken away; "everyone" replaces the others and is replaced by any of them; none left means everyone. */
export function toggleLessonLevel(kept: string | null | undefined, pressed: string, order: string[]) {
  if (pressed === EVERY_LEVEL) return EVERY_LEVEL;
  const had = lessonLevels(kept).filter(one => one !== EVERY_LEVEL);
  const next = had.includes(pressed) ? had.filter(one => one !== pressed) : [...had, pressed];
  const at = (one: string) => { const index = order.indexOf(one); return index < 0 ? order.length : index; };
  return next.length ? next.sort((a, b) => at(a) - at(b)).join(', ') : EVERY_LEVEL;
}
// The most asked-for first: what people enjoy (K-pop, dramas, travel, hobbies) draws more learners than exams do.
// Every list of topics, for teachers and for students, is shown in this order.
export const LESSON_CATEGORIES = ['K-POP', 'K-드라마', '여행', '취미/문화', '한국어', '회화', 'TOPIK', '비즈니스', '발음 교정'];
/** Topics in the order above; one that is not in the list (added by an administrator) comes after them, by name. */
export const byPopularity = (a: string, b: string) => {
  const at = (topic: string) => { const index = LESSON_CATEGORIES.indexOf(topic); return index < 0 ? LESSON_CATEGORIES.length : index; };
  return at(a) - at(b) || a.localeCompare(b);
};
export const LESSON_LANGUAGES = ['한국어', '영어', '일본어', '중국어', '스페인어', '프랑스어', '포르투갈어', '아랍어', '베트남어'];
export const LESSON_SUPPORTED_LANGUAGES = ['한국어', '영어', '일본어', '중국어', '스페인어', '프랑스어', '포르투갈어', '아랍어', '베트남어'];
/** One-to-one lessons are put away for the first opening: only group lessons and free trials are offered and listed. */
export const ONE_ON_ONE_OPEN: boolean = false;
export const LESSON_DURATIONS = [
  { label: '50분 수업', minutes: 50 },
  { label: '70분 수업', minutes: 70 },
];
