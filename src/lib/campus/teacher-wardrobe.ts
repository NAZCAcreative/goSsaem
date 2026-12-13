export const teacherWardrobe = [
  { id: 'teacherPracticum', en: 'Student teacher', ko: '책을 안은 교생 선생님', palette: 35, group: 'personas', hat: null,
    features: { hair: 'ponytail', eyes: 'puppy', brows: 'soft' } },
  { id: 'teacherBookworm', en: 'Poised bookworm', ko: '학구파 새침 선생님', palette: 23, group: 'personas', hat: null,
    features: { hair: 'bob', eyes: 'cat', brows: 'arched' } },
  { id: 'teacherIntellectual', en: 'Thoughtful lecturer', ko: '지적인 선생님', palette: 7, group: 'personas', hat: null, glasses: 'round',
    features: { hair: 'teacherPompadour', eyes: 'oval', brows: 'gentle' } },
  { id: 'teacherGreyMaster', en: 'Elder schoolmaster', ko: '백발 노훈장', palette: 30, group: 'seodang', hat: 'gat' },
  { id: 'teacherBlueScholar', en: 'Blue-robed scholar', ko: '청포 유생', palette: 33, group: 'seodang', hat: 'yugeon' },
  { id: 'teacherBrushTutor', en: 'Brushwork tutor', ko: '붓글씨 훈장', palette: 35, group: 'seodang', hat: 'gat', glasses: 'round' },
  { id: 'teacherBlazer', en: 'Lecture suit', ko: '강의 정장', palette: 7, group: 'class', hat: null },
  { id: 'teacherCardigan', en: 'Classroom cardigan', ko: '교실 가디건', palette: 21, group: 'class', hat: null },
  { id: 'teacherApron', en: 'Workshop apron', ko: '공방 실습복', palette: 34, group: 'class', hat: null },
  { id: 'teacherTrack', en: 'Coach tracksuit', ko: '체육 수업복', palette: 33, group: 'class', hat: null },
  { id: 'teacherSeodang', en: 'Seodang tutor', ko: '서당 훈장', palette: 30, group: 'tradition', hat: 'gat' },
  { id: 'teacherInk', en: 'Master calligrapher', ko: '서예 대가', palette: 28, group: 'tradition', hat: null },
  { id: 'teacherStars', en: 'Court astronomer', ko: '궁중 천문관', palette: 25, group: 'tradition', hat: 'bokdu' },
  { id: 'teacherTea', en: 'Tea ceremony master', ko: '다도 선생', palette: 24, group: 'tradition', hat: null },
  { id: 'teacherPansori', en: 'Pansori singer', ko: '판소리 명창', palette: 23, group: 'tradition', hat: 'hwagwan' },
  { id: 'teacherNoble', en: 'Royal tutor', ko: '귀족 가정교사', palette: 3, group: 'fantasy', hat: 'crown' },
  { id: 'teacherSaint', en: 'Pilgrim saint', ko: '순례의 성자', palette: 39, group: 'fantasy', hat: null },
  { id: 'teacherAngel', en: 'Dawn angel', ko: '새벽의 천사', palette: 22, group: 'fantasy', hat: 'halo' },
  { id: 'teacherMoon', en: 'Moon mage', ko: '달빛 마법사', palette: 13, group: 'fantasy', hat: 'witch' },
  { id: 'teacherGrove', en: 'Forest sage', ko: '숲의 현자', palette: 21, group: 'fantasy', hat: 'flowerCrown' },
] as const;

export type TeacherOutfit = typeof teacherWardrobe[number];

export const teacherHairstyles = [
  { id: 'teacherChignon', en: 'Binyeo chignon', ko: '비녀 쪽머리' },
  { id: 'teacherPompadour', en: 'Classic pompadour', ko: '클래식 포마드' },
  { id: 'teacherStudioLob', en: 'Studio wavy lob', ko: '공방 웨이브 단발' },
] as const;

export const teacherEffects = [
  { id: 'starlight', en: 'Golden stars', ko: '금빛 별' },
  { id: 'blossoms', en: 'Plum blossoms', ko: '매화 꽃송이' },
  { id: 'fireflies', en: 'Fireflies', ko: '반딧불이' },
] as const;
export type TeacherEffect = typeof teacherEffects[number]['id'];
