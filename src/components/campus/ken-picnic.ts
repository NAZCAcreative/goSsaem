import rig from '../../../public/campus/avatars/ken-picnic/v1/model.json';
import materials from '../../../public/campus/avatars/ken-picnic/v1/materials.json';
import clip from '../../../public/campus/avatars/ken-picnic/v1/greeting.json';
import { joint, mix, Model, surface, type Point3, type Transform } from './avatar-mesh';
import { buckle, curl, curtainHair, leatherBox, loop } from './avatar-spring';

export const picnicColors = Object.fromEntries(Object.entries(materials).filter(([k]) => k !== 'version')
  .map(([key, value]) => [key, parseInt(String(value).slice(1), 16)])) as Record<Exclude<keyof typeof materials, 'version'>, number>;

const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
function envelope(t: number, [a, b, c, d]: number[]) {
  return smooth((t-a)/(b-a)) * (1-smooth((t-c)/(d-c)));
}
export function picnicGreeting(phase: number) {
  const arm = envelope(phase, clip.arm);
  const keys = clip.satchelSwing;
  const index = keys.findIndex(([at]) => phase <= at);
  let sway = 0;
  if (index > 0) {
    const [t0, x0] = keys[index-1], [t1, x1] = keys[index];
    sway = x0 + (x1-x0) * smooth((phase-t0)/(t1-t0));
  }
  return { gaze: envelope(phase, clip.gaze), smile: envelope(phase, clip.smile), arm, sway,
    fingers: arm * Math.sin(Math.max(0, phase-clip.arm[1]) * 2*Math.PI*clip.wristCycles/(clip.arm[2]-clip.arm[1])) };
}

function beretPoint(u: number, t: number): Point3 {
  const {radius, depth, crown, hem, lean, earDrop} = rig.beret;
  const x = Math.sin(u), z = Math.cos(u);
  const edgeY = hem - earDrop*x + 8*z;
  const theta = t*Math.acos((edgeY-4)/(crown-4));
  const radiusAt = Math.sin(theta), tilt = (1 - t*t);
  const tuck = Math.max(0,x)**3 * Math.exp(-(((t-.77)/.13)**2));
  const lifted = Math.max(0,-x)*Math.sin(t*Math.PI);
  const width = radius * (1 + .14 * Math.sin(Math.PI*t)**2) - 3.5*tuck + 3.5*lifted;
  return [lean*tilt + width*radiusAt*x, 4+(crown-4)*Math.cos(theta)+5.3*lifted-4.8*tuck,
    -4 + (depth+3*Math.sin(Math.PI*t))*radiusAt*z + 2.4*tilt];
}
const beret = surface(88, 34, beretPoint);
beret.material = 'felt';
const hem = surface(88, 12, (u,t) => {
  const [x,y,z] = beretPoint(u,1), roll = Math.sin(Math.PI*t);
  return [x*(1-.075*t)+Math.sin(u)*roll*1.1, y-2.9*roll-.85*t, -4+(z+4)*(1-.075*t)+Math.cos(u)*roll*1.1];
});
hem.material = 'felt';
const lining = surface(88, 6, (u,t) => {
  const [x,y,z] = beretPoint(u,1);
  return [x*.925*(1-t), (y-.85)*(1-t)+15*t, -4+(z+4)*.925*(1-t)];
});
export function picnicBeret(model: Model, head: Transform) {
  model.add(beret, head, picnicColors.felt);
  model.add(hem, head, picnicColors.rolledFelt);
  model.add(lining, head, picnicColors.lining);
  const [x,y,z] = beretPoint(.54,.66);
  const pin = joint(head, [x+.85,y+1.2,z+1.3], [-38,33,16]);
  for (const sign of [-1,1]) {
    model.add(loop, joint(pin,[sign*2.2,.9,.3],[0,0,sign*48]), picnicColors.brass, [1.12,1.2,1]);
    model.stroke(pin, [[0,-.3,1],[sign*1.1,-2.3,1.4],[sign*3.4,-4.1,1.5]],.6,picnicColors.brass);
  }
  model.oval(pin,[0,0,1],[1.2,1.1,.85],0xf4d392);
}

const temple = curl(rig.templeLock as Point3[], 4.1, 3.6,.18);
const rearLock = curl([[-4,17,32],[-9,6,37],[-8,-5,40],[-4,-12,37],
  [0,-22,34],[4,-27,26],[10,-25,22]],9.2,3.8,.22);
export function picnicHair(model: Model, head: Transform, color: number, fitted: boolean) {
  curtainHair(model,head,color,fitted,true);
  for (const [angle, offset, length] of rig.napeLocks) {
    const attachment = joint(head,[0,offset,-3],[0,angle,0]);
    model.add(rearLock,attachment,mix(color,0xb37d42,.16 + (angle%3)*.04),[1,length,1.05]);
  }
  for (const side of [-1,1])
    model.add(temple,joint(head,[side*6,0,1],[0,side*68,side*3]),mix(color,0xffd489,.24));
}

// The strap and bag meet at the same two brass rings. The flap wraps around
// a raised gusset, which is visible from either side during a turn.
export function picnicSatchel(model: Model, body: Transform, sway: number) {
  const [px,py,pz] = rig.satchelPivot;
  const anchor = joint(body,[px,py,pz],[1,49,4+sway]);
  const front: Point3[] = [[-18,46,8],[-15,43,14],[-11,37,18.5],[-4,30,21.4],[7,21,21.6],
    [17,13,19.2],[24,7.7,18],[28,6.3,15]];
  const back: Point3[] = [[-18,46,8],[-18,47,0],[-16,45,-11],[-8,37,-18],
    [2,26,-20.8],[12,16,-20],[21,9,-14.6],[26,5.8,-9]];
  for (const chain of [front,back]) {
    model.stroke(body,chain,2.2,picnicColors.leather);
    model.stroke(body,chain.map(([x,y,z])=>[x-.8,y+.55,z+(chain===front ? 1.45:-1.45)]),.34,picnicColors.flap);
  }
  const bag = joint(anchor,[0,-7,0]);
  model.add(leatherBox,bag,picnicColors.leather,rig.satchelSize as Point3);
  for (const sign of [-1,1]) {
    model.add(leatherBox,joint(bag,[sign*10.5,-.5,.25]),mix(picnicColors.leather,0x4b3528,.2),[1.7,8.0,6]);
    model.add(loop,joint(anchor,[sign*10.1,2,1.3],[0,sign*56,0]),picnicColors.brass);
  }
  model.add(leatherBox,joint(bag,[0,3.4,3.65]),picnicColors.flap,[12.0,6.55,4.9]);
  const seam: Point3[] = [[-10,5,8.1],[-10.1,1.3,8.3],[-8.1,-.8,8.45],[-5.1,-1.6,8.63],
    [0,-1.85,8.76],[5.1,-1.6,8.63],[8.1,-.8,8.45],[10.1,1.3,8.3],[10,5,8.1]];
  for (let i=1; i<seam.length; i++) {
    const a=seam[i-1], b=seam[i];
    for (const start of [0,.5]) {
      const at=(t:number)=>a.map((v,k)=>v+(b[k]-v)*t) as Point3;
      model.stroke(bag,[at(start),at(start+.32)],.33,picnicColors.stitch);
    }
  }
  model.add(leatherBox,joint(bag,[0,-3.5,7.85]),picnicColors.leather,[2.05,3.8,1.05]);
  buckle(model,joint(bag,[0,-3.3,8.95]),2.55,2);
}
