// 수업 등록(/teacher/lessons/new/details)과 수업 수정(/teacher/lessons/edit)이 같은 값을 써야
// DB에 저장된 level/category/language가 수정 화면에서도 그대로 선택된 상태로 보인다.
export const LESSON_LEVELS = ['누구나', '입문', '초급', '중급', '고급', '비즈니스'];
// The most asked-for first: what people enjoy (K-pop, dramas, travel, hobbies) draws more learners than exams do.
// Every list of topics, for teachers and for students, is shown in this order.
export const LESSON_CATEGORIES = ['K-POP', 'K-드라마', '여행', '취미/문화', '회화', 'TOPIK', '비즈니스', '발음 교정'];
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
