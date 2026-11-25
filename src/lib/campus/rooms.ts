export const campusRooms = [
  { id: 'plaza', name: 'Campus Plaza', ko: '캠퍼스 광장', capacity: 20, category: ['Community', '커뮤니티'], description: ['Meet in the courtyard at the heart of the school.', '학교 한가운데 있는 광장에서 친구들을 만나는 공간이에요.'], phrase: ['반가워요!', 'Nice to meet you!'] },
  { id: 'cafe', name: 'Student Cafe', ko: '학생 카페', capacity: 15, category: ['Conversation', '회화'], description: ['A café counter for everyday conversations in Korean.', '카페에서 주문하고 일상의 한국어를 나누는 공간이에요.'], phrase: ['따뜻한 차 한 잔 주세요.', 'One cup of hot tea, please.'] },
  { id: 'kpop', name: 'K-POP Club', ko: 'K-POP 동아리방', capacity: 15, category: ['Music', '음악'], description: ['A rehearsal room for talking about your favorite Korean music.', '좋아하는 한국 음악에 관해 이야기하는 연습실이에요.'], phrase: ['어떤 노래를 좋아해요?', 'What songs do you like?'] },
  { id: 'library', name: 'Library', ko: '도서관', capacity: 12, category: ['Study', '학습'], description: ['Find a quiet corner for reading and learning new words.', '새로운 단어를 읽고 공부하는 조용한 공간이에요.'], phrase: ['이 단어는 무슨 뜻이에요?', 'What does this word mean?'] },
  { id: 'rooftop', name: 'Rooftop Garden', ko: '옥상 정원', capacity: 8, category: ['Outdoors', '야외'], description: ['Take a study break among the plants on the rooftop.', '옥상 화단 곁에서 공부하다 잠깐 쉬어 가요.'], phrase: ['오늘 날씨가 좋네요.', 'The weather is lovely today.'] },
  { id: 'lounge', name: 'Beginner Lounge', ko: '새내기 라운지', capacity: 10, category: ['New students', '신입생'], description: ['A welcoming lounge to practice your first introductions.', '첫 인사와 자기소개를 연습하는 새내기 공간이에요.'], phrase: ['제 이름은 민지예요.', 'My name is Minji.'] }
] as const;

export type CampusRoom = typeof campusRooms[number];

export function findCampusRoom(id: string | undefined) {
  return campusRooms.find(room => room.id === (id ?? 'plaza'));
}
