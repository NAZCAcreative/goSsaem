import { createClient } from '@/lib/supabase/client';

/** How a classroom is furnished. The teacher chooses one, and every lesson they teach is held in it. */
export const CLASSROOM_STYLES = ['seodang', 'hyanggyo', 'dancheong', 'dalbit', 'cheongja'] as const;
export type ClassroomStyle = (typeof CLASSROOM_STYLES)[number];
export const classroomStyle = (value: unknown): ClassroomStyle => CLASSROOM_STYLES.find(style => style === value) ?? 'seodang';

/** Names and what each looks like, with three colours to show it by: wall, wood and accent. */
export const CLASSROOM_STYLE_INFO: Record<ClassroomStyle, { en: string; ko: string; aboutEn: string; aboutKo: string; colors: [string, string, string] }> = {
  seodang: { en: 'Seodang', ko: '서당', aboutEn: 'Warm honey wood and paper windows', aboutKo: '따뜻한 나무와 창호', colors: ['#f8f0e0', '#6b4630', '#5b7791'] },
  hyanggyo: { en: 'Old lecture hall', ko: '향교', aboutEn: 'Faded red panels, a dark floor and a name board', aboutKo: '바랜 붉은 벽, 짙은 마루와 현판', colors: ['#cf9c92', '#56352a', '#3f8f7a'] },
  dancheong: { en: 'Dancheong', ko: '단청', aboutEn: 'Red pillars and painted beams', aboutKo: '붉은 기둥과 단청 들보', colors: ['#f7efde', '#a83c2b', '#2f7468'] },
  dalbit: { en: 'Moonlight', ko: '달빛', aboutEn: 'A night room under a full moon', aboutKo: '보름달이 뜬 밤의 교실', colors: ['#3c4a6b', '#4f3327', '#f4e3a3'] },
  cheongja: { en: 'Celadon', ko: '청자', aboutEn: 'Pale jade walls and light wood', aboutKo: '옥빛 벽과 밝은 나무', colors: ['#dfece4', '#d6bc92', '#79b3a1'] },
};

export async function saveClassroomStyle(style: ClassroomStyle): Promise<boolean> {
  const { data, error } = await createClient().rpc('classroom_style_set', { p_style: style });
  return !error && data === true;
}

/** The signed-in teacher's own classroom style; the first one when they never chose. */
export async function loadClassroomStyle(): Promise<ClassroomStyle> {
  const { data, error } = await createClient().rpc('classroom_style_get');
  return error ? 'seodang' : classroomStyle(data);
}
