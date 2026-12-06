import type { AvatarLook, Motion } from '@/lib/campus/plaza-avatar';
import { along, mix } from '../avatar-mesh';
import rig from '../../../../public/campus/avatars/ken-picnic/v2/model.r2.json';
import clip from '../../../../public/campus/avatars/ken-picnic/v2/greeting.json';
import { attach, cached, clamp, joint, Model, origin, oval, seam, type Point3, type Transform } from './geometry';
import { face, eyePair, hair, headwear, skinColor } from './head';
import { coatColor, cuff, fingers, footwear, satchel, shin, sleeve, strap, thigh, torso } from './clothes';
import { palette as c } from './palette';

const tau = Math.PI * 2;
const smooth = (x: number) => {
  const v = clamp(x);
  return v * v * (3 - 2 * v);
};
const envelope = (t: number, [a, b, c, d]: number[]) => smooth((t - a) / (b - a)) * (1 - smooth((t - c) / (d - c)));
export function greetingAt(t: number) {
  const arm = envelope(t, clip.arm);
  const keys = clip.satchelSwing;
  const i = keys.findIndex(([time]) => t <= time);
  let sway = 0;
  if (i > 0) {
    const [a, x] = keys[i - 1],
      [b, y] = keys[i];
    sway = x + (y - x) * smooth((t - a) / (b - a));
  }
  return {
    gaze: envelope(t, clip.gaze),
    smile: envelope(t, clip.smile),
    arm,
    sway,
    wrist: arm * Math.sin(clamp((t - clip.arm[1]) / (clip.arm[2] - clip.arm[1])) * tau * clip.wristCycles),
  };
}
function between(a: Point3, b: Point3, t: number): Point3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function downward(parent: Transform, a: Point3, b: Point3) {
  return along(parent, a, [2 * a[0] - b[0], 2 * a[1] - b[1], 2 * a[2] - b[2]]);
}
function limbs(
  m: Model,
  body: Transform,
  look: AvatarLook,
  motion: Motion,
  beat: number,
  arm: number,
  wrist: number,
) {
  const skin = skinColor(look.skin),
    color = coatColor(look.top);
  for (const s of [-1, 1]) {
    const shoulder: Point3 = [s * rig.shoulder[0], rig.shoulder[1], rig.shoulder[2]];
    const holding = s > 0 && (look.accessory === 'satchel' || look.accessory === 'bookbag');
    let elbow: Point3 = [s * (holding ? 25.6 : 26.3), holding ? 23.7 : 24.2, holding ? 1.9 : 2.3];
    let hand: Point3 = [s * (holding ? 10.8 : 24.0), holding ? 20.7 : 1.9, holding ? 17.95 : 4.6];
    const swing = motion === 'walk' ? s * beat : 0;
    elbow[2] -= swing * 3.8;
    hand[2] -= swing * (holding ? 2.1 : 8.3);
    if (motion === 'sit') {
      elbow[2] += 4;
      hand = holding ? [11, 17, 24] : [-18, 4, 25];
    }
    if (s < 0 && motion === 'wave') {
      elbow = between(elbow, [-33.8, 47, -0.6], arm);
      hand = between(hand, [-38.5, 72.9, 8.1], arm);
    }
    if (motion === 'dance') {
      elbow[0] += s * 6;
      hand[0] += s * 10;
      hand[1] += 4 + beat * s * 5;
    }
    // A continuous swept sleeve deforms around the two bones, with the ribbing attached at the wrist.
    attach(m, body, sleeve(shoulder, elbow, hand, color), 'sleeve');
    const length = Math.hypot(hand[0] - elbow[0], hand[1] - elbow[1], hand[2] - elbow[2]);
    const fore = downward(body, elbow, hand);
    m.add(cuff, joint(fore, [0, -length + 4.8, 0]), mix(color, c.knitShade, 0.18), [4.67, 4.85, 4.7]);
    Object.assign(m.parts[m.parts.length - 1], { semantic: 'sleeve' });
    const palm = holding
      ? joint(body, hand, [-18, 9, -59])
      : joint(body, hand, [motion === 'wave' && s < 0 ? arm * -9 : 8, 0, s < 0 ? 6 + arm * (172 + wrist * 12) : -6]);
    attach(m, palm, fingers(skin, s, motion === 'wave' && s < 0 && arm > 0.45), 'hand');
  }
}
function legs(
  m: Model,
  look: AvatarLook,
  motion: Motion,
  phase: number,
  pelvisHeight: number,
  plantedPhase?: number,
) {
  const skin = skinColor(look.skin);
  for (const s of [-1, 1]) {
    const planted = (motion === 'idle' || motion === 'wave') && plantedPhase !== undefined;
    const step = ((planted ? plantedPhase : phase)! + (s > 0 ? 0.5 : 0)) % 1;
    const walking = motion === 'walk',
      sitting = motion === 'sit';
    const travel = Math.sin(tau * step);
    const z = walking || planted ? 1.6 + rig.stride * travel : sitting ? 24 : 1.6;
    const footY = rig.ankleHeight + (walking && step > 0.5 ? 5.0 * travel * travel : 0);
    const hip: Point3 = [s * rig.hip[0], pelvisHeight + rig.hip[1], 0],
      foot: Point3 = [s * (sitting ? 11.8 : 10.35), footY, z];
    const dy = hip[1] - foot[1],
      dz = foot[2] - hip[2],
      distance = Math.hypot(dy, dz);
    const reach = Math.min(distance, 56.8);
    const offset = Math.sqrt(Math.max(0, 28.4 ** 2 - (reach / 2) ** 2));
    // Two-bone IK fixes the sole during the support half and gives the swing foot clearance.
    const knee: Point3 = [
      s * (sitting ? 18.2 : 10.1),
      (hip[1] + foot[1]) / 2 + (dz / distance) * offset,
      (hip[2] + foot[2]) / 2 + (dy / distance) * offset,
    ];
    attach(m, downward(origin, hip, knee), thigh(skin, look.bottom));
    attach(m, downward(origin, knee, foot), shin(skin, look.bottom));
    attach(m, joint(origin, foot, [0, s * (sitting ? 25 : 3.5), 0]), footwear(look.shoes), 'shoe');
  }
}
const glasses = cached(() => {
  const m = new Model();
  for (const s of [-1, 1]) {
    const p = joint(origin, [s * 11.5, 0, 24], [-3, s * 20, 0]);
    const ring = Array.from(
      { length: 17 },
      (_, i): Point3 => [7.65 * Math.cos((i * tau) / 16), 6.25 * Math.sin((i * tau) / 16), 0.8],
    );
    seam(m, p, ring, 0.65, c.welt, 'leather');
    seam(
      m,
      origin,
      [
        [s * 18.5, 1, 21.6],
        [s * 25.8, 2, 15.7],
        [s * 29, 1, 5.5],
      ],
      0.55,
      c.welt,
      'leather',
    );
  }
  seam(
    m,
    origin,
    [
      [-4.1, 0.3, 25.8],
      [0, 1.6, 26.3],
      [4.1, 0.3, 25.8],
    ],
    0.61,
    c.brass,
    'brass',
  );
  return m;
});
export function picnicModel(look: AvatarLook, motion: Motion, phase: number, plantedPhase?: number, turnDirection?: number) {
  const m = new Model(),
    t = clamp(phase),
    beat = Math.sin(t * tau);
  const g = greetingAt(motion === 'wave' ? t : 0),
    seated = motion === 'sit';
  // A zero turn keeps the map greeting's gaze steady. Previews use the clip's authored glance.
  const glance = turnDirection === undefined ? g.gaze : turnDirection * g.gaze * clamp((0.3 - t) / 0.17);
  const height = seated
    ? 34
    : rig.pelvis[1] +
      (motion === 'walk' ? 0.45 * Math.sin(t * tau * 2) : motion === 'dance' ? 2.1 * Math.abs(beat) : 0);
  const bow = motion === 'bow' ? 25 * Math.sin(t * Math.PI) : 0;
  const body = joint(
    origin,
    [motion === 'dance' ? beat * 2.3 : 0, height, 0],
    [bow, -3.7 * g.arm, motion === 'dance' ? 4 * beat : 0],
  );
  const head = joint(body, rig.head as Point3, [
    bow * 0.25,
    turnDirection === undefined ? -7 * g.gaze : 7 * glance,
    -1.85 * g.arm + (look.face === 'curious' ? 2.5 : 0),
  ]);
  legs(m, look, motion, t, height, plantedPhase);
  attach(m, body, torso(look.top, look.bottom));
  oval(m, body, [0, 59.7, 0], [6.05, 8.2, 6.7], skinColor(look.skin), 'skin');
  if (look.accessory === 'satchel' || look.accessory === 'bookbag') {
    const personal = look.accessory === 'bookbag';
    attach(m, body, strap(personal));
    const bag = joint(body, rig.satchelPivot as Point3, [
      1,
      personal ? 44 : 29,
      2 + g.sway + (motion === 'walk' ? beat * 1.9 : 0),
    ]);
    attach(m, joint(bag, [0, -8.8, 0]), satchel(personal), 'bag');
  }
  limbs(m, body, look, motion, beat, g.arm, g.wrist);
  attach(m, head, face(look.skin), 'face');
  const blink = motion === 'idle' ? clamp(Math.round(t * 12) / 2) : 0;
  attach(
    m,
    head,
    eyePair(look.face, blink, Math.round(glance * 12) / 12, Math.round(g.smile * 10) / 10),
    'expression',
  );
  attach(m, head, hair(look.hair, look.hairColor));
  attach(m, head, headwear(look.hat));
  if (look.accessory === 'glasses') attach(m, head, glasses());
  if (look.accessory === 'scarf') oval(m, body, [0, 54.5, 2], [11, 4.7, 10], 0xc77656, 'knit');
  if (look.accessory === 'blossom') {
    const clip = joint(head, [-25, 10.7, 28.7], [-7, -28, -11]);
    for (let i = 0; i < 5; i++) {
      const p = joint(clip, [0, 0, 0], [0, 0, i * 72]);
      oval(m, p, [0, 2.45, 0.75], [1.77, 2.9, 0.97], c.pink, 'felt', [-15, 0, 0]);
    }
    oval(m, clip, [0, 0, 1.5], [1.36, 1.36, 1.08], c.brass, 'brass');
  }
  // Scale in model space about the established foot plane, so the revised head volume
  // occupies the same screen height from the original plaza camera.
  const scale = rig.scaleAtSole;
  for (const part of m.parts) {
    part.frame[3] *= scale;
    part.frame[7] = rig.solePlane + (part.frame[7] - rig.solePlane) * scale;
    part.frame[11] *= scale;
    part.size = [part.size[0] * scale, part.size[1] * scale, part.size[2] * scale];
  }
  return m;
}
