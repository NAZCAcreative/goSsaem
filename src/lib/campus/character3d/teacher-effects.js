/* eslint-disable */
// Generated from public/dev/avatar-best/teacher-effects.js by scripts/sync-character3d.cjs. Edit that file, then run the script.
import * as THREE from 'three';

const materials = new Map();
const clamp = x => Math.min(1, Math.max(0, x));

// Camera-facing particles stay readable from either side of the character.
// Each effect shares one small texture and material across live and portrait stages.
function particleMaterial(effect) {
  if (materials.has(effect)) return materials.get(effect);
  const size = 64, pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (2*x+1)/size-1, v = (2*y+1)/size-1, r = Math.hypot(u,v);
    let color, alpha;
    if (effect === 'blossoms') {
      const edge = .64 + .19*Math.cos(5*Math.atan2(v,u));
      alpha = clamp((edge-r)*28);
      color = r < .14 ? [255,209,99] : r > edge-.12 ? [202,88,117] : [252,170,184];
    } else if (effect === 'starlight') {
      const d = Math.sqrt(Math.abs(u)) + Math.sqrt(Math.abs(v));
      alpha = Math.max(clamp((1.10-d)*17), .28*clamp(1-r)**2);
      color = d < .70 ? [255,249,202] : [234,165,60];
    } else {
      alpha = Math.max(clamp((.29-r)*22), .84*clamp(1-r)**1.7);
      color = r < .23 ? [255,250,158] : [95,190,116];
    }
    pixels.set([...color, Math.round(255*alpha)], (y*size+x)*4);
  }
  const map = new THREE.DataTexture(pixels,size,size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const material = new THREE.SpriteMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
  materials.set(effect,material);
  return material;
}

export function addTeacherEffect(root,effect,headHeight) {
  if (!['starlight','blossoms','fireflies'].includes(effect)) return;
  const group = new THREE.Group();
  group.name = 'TeacherEffect';
  root.add(group);
  const material = particleMaterial(effect), count = effect === 'fireflies' ? 12 : 9;
  for (let i=0;i<count;i++) group.add(new THREE.Sprite(material));
  const update = time => {
    group.children.forEach((sprite,i)=>{
      const phase = i*2.39996, side = i%2 ? 1 : -1;
      const t = (i/count + time*(effect === 'blossoms' ? .075 : .046))%1;
      const level = effect === 'blossoms' ? 1-t : t;
      sprite.position.set(side*(.79+.21*Math.sin(phase+time*.56)+.16*level),
        .24+level*(headHeight+.20),.36*Math.cos(phase+time*.52));
      const pulse = .78+.22*Math.sin(time*1.7+phase);
      const fade = Math.min(1,t*13,(1-t)*13);
      const diameter = (effect === 'fireflies' ? .31 : effect === 'blossoms' ? .19 : .23)*pulse*fade;
      sprite.scale.set(diameter*(effect === 'blossoms' ? .80+.20*Math.cos(phase+time) : 1),diameter,1);
    });
  };
  update(.5);
  return update;
}
