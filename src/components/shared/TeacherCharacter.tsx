'use client';

import { CharacterPortrait } from '@/components/campus/CharacterView';
import { defaultCharacterLook, type CharacterLook } from '@/lib/campus/character-look';
import { teacherWardrobe } from '@/lib/campus/teacher-wardrobe';

const tints = ['#f6ecd9', '#e6f0df', '#e9e6f3', '#f7e4df', '#dfeef0'];

/** Stands in for a teacher with no photo. The same name always gets the same character, so a list stays stable between visits. */
export default function TeacherCharacter({ name }: { name: string }) {
  let seed = 0;
  for (const letter of name) seed = (seed * 31 + letter.codePointAt(0)!) >>> 0;
  const persona = teacherWardrobe[seed % teacherWardrobe.length];
  const look: CharacterLook = {
    ...defaultCharacterLook(), body: 'idol', outfit: persona.id, palette: persona.palette, hat: persona.hat,
    glasses: 'glasses' in persona ? persona.glasses : null, ...('features' in persona ? persona.features : {}),
  };
  return <span className="block h-full w-full" style={{ backgroundColor: tints[seed % tints.length] }}><CharacterPortrait look={look} view="bust" /></span>;
}
