/** Types for the code-built character (clay3d.js is generated from the prototype; see scripts/sync-character3d.cjs). */
export type ModelPalette = { top: number; trim: number; bottom: number; accent: number; shoes: number; sole: number };
export type ModelLook = {
  skin: number; hair: string; hairColor: number; outfit: string; palette: ModelPalette;
  eyes?: string; eyeColor?: number; brows?: string; face?: string; body?: string; gender?: string;
  hat?: string | null; glasses?: string | null; bag?: string | null; waist?: boolean;
  effect?: import('../teacher-wardrobe').TeacherEffect;
};
export type CharacterObject = {
  rotation: { y: number };
  position: { x: number; y: number; z: number };
  traverse(visit: (part: { isMesh?: boolean; geometry?: { dispose(): void } }) => void): void;
  userData: {
    /** Moves the character and returns what happened this frame (step, jump, land, beat, clap, wave, sit, bow, shock). */
    pose(motion: string, time: number): string[];
    lookAt: { x: number; y: number } | null;
    /** How high the middle of the head is when standing. */
    head: number;
  };
};
export const CHOICES: { skin: number[]; hairColor: number[]; eyeColor: number[]; palette: ModelPalette[] };
export function makeCharacter(look: ModelLook): CharacterObject;
export const STRIDE: number;
// three ships without type declarations in this project; the stage code keeps its use of it small.
export const THREE: any;
/** The light of the place figures stand in; see illustration.js. Set it before drawing and put it back after. */
export const atmosphere: { tint: { value: THREEColor }; lamp: { value: THREEColor }; from: { value: { set(x: number, y: number, z: number): { normalize(): void } } } };
type THREEColor = { setRGB(r: number, g: number, b: number): void };
