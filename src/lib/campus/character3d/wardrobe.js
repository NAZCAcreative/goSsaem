/* eslint-disable */
// Generated from public/dev/avatar-best/wardrobe.js by scripts/sync-character3d.cjs. Edit that file, then run the script.
import * as THREE from 'three';
import { dressGpt, schoolShoes } from './wardrobe-base.js';

const TAU = 2 * Math.PI;
const porcelain = 0xfff2df, jade = 0x9bd3b9, wine = 0xa34463, gold = 0xd6aa69;
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
const blend = THREE.MathUtils.lerp;

// Sample a panel directly on its underlying garment so it follows the cloth
// through body reshaping, including the wider hips and narrower idol torso.
function panel(rows, cols, point, pigment) {
  const xyz = [], uv = [], triangles = [], shade = [];
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= cols; col++) {
      const u = col / cols, v = row / rows;
      xyz.push(...point(u, v));
      uv.push(u, v);
      if (pigment) shade.push(pigment(u, v));
      if (row < rows && col < cols) {
        const i = row * (cols + 1) + col, j = i + cols + 1;
        triangles.push(i, i + 1, j, j, i + 1, j + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (pigment) g.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1));
  g.setIndex(triangles);
  g.computeVertexNormals();
  return g;
}

function place(sculpt, geometry, color, finish = 'cloth') {
  sculpt.add(geometry, color, undefined, undefined, undefined, finish);
}

function coatSurface(profile, back = false) {
  return (x, y, lift = .012) => {
    const height = THREE.MathUtils.clamp(y, profile[0][1], profile.at(-1)[1]);
    let i = 1;
    while (i < profile.length - 1 && height > profile[i][1]) i++;
    const [r0,y0] = profile[i - 1], [r1,y1] = profile[i];
    const r = blend(r0, r1, (height - y0) / (y1 - y0));
    return [x, y, (back ? -1 : 1) * (Math.sqrt(Math.max(.0001, r * r - x * x)) + lift)];
  };
}

// Soft raised strips, described by the centre, half-width and optional slant
// at each station. Subdivision lets even broad lapels hug a round chest.
function strip(sculpt, map, stations, color, lift, finish = 'cloth') {
  const count = stations.length - 1;
  place(sculpt, panel(count * 3, 6, (u, v) => {
    const i = Math.min(count - 1, Math.floor(v * count)), f = v * count - i;
    const a = stations[i], b = stations[i + 1], side = 2 * u - 1;
    return map(blend(a[0], b[0], f) + side * blend(a[2], b[2], f),
      blend(a[1], b[1], f) + side * blend(a[3] || 0, b[3] || 0, f),
      lift + .008 * (1 - side * side));
  }), color, finish);
}

function blossom(sculpt, h, at, size, petals) {
  for (let i = 0; i < 5; i++) {
    const angle = i * TAU / 5;
    sculpt.add(h.ball(12, 8), petals,
      [at[0] + size * .52 * Math.sin(angle), at[1] + size * .52 * Math.cos(angle), at[2]],
      [size * .40, size * .52, size * .19], [0, 0, -angle], 'enamel');
  }
  sculpt.add(h.ball(10, 7), gold, [at[0], at[1], at[2] + size * .16],
    [size * .28, size * .28, size * .19], undefined, 'metal');
}

function plumBranch(skirt, h, silk, c) {
  const thread = mix(c.bottom, gold, .65), petal = mix(porcelain, c.bottom, .22);
  const at = (a, t, lift = .023) => silk(a, t, lift);
  for (const stations of [
    [[-.75,.17],[-.56,.207],[-.41,.262],[-.26,.346],[-.21,.425]],
    [[-.53,.218],[-.48,.296],[-.55,.363]],
    [[-.356,.292],[-.235,.296],[-.125,.325]],
  ]) {
    place(skirt, h.tube(stations.map(([a,t])=>at(a,t)), .0065, 14), thread);
  }
  for (const [a,t,size] of [[-.218,.417,.059],[-.548,.367,.040],[-.127,.33,.033]]) {
    for (let i = 0; i < 5; i++) {
      const angle = i * TAU / 5;
      place(skirt, panel(5,12,(u,v)=>{
        const theta = u * TAU, width = .38 * Math.cos(theta) * v;
        const length = .44 + .54 * Math.sin(theta) * v;
        return at(a + size * (Math.sin(angle)*length + Math.cos(angle)*width) * 1.3,
          t + size * (Math.cos(angle)*length - Math.sin(angle)*width) * 1.46, .025 + .004*(1-v));
      }), petal);
    }
    skirt.add(h.ball(10,7), gold, at(a,t,.031), [size*.21,size*.20,size*.13]);
  }
}

function silkSkirt(rig, h, c, modern) {
  const hem = modern ? .391 : .29, waist = .945;
  const pleats = modern ? 6 : 8, amplitude = modern ? .026 : .049;
  const phase = (a, t) => pleats * a + .65 * (1 - t) + .17 * Math.sin(2 * a);
  const silk = (a, t, lift = 0) => {
    const wave = Math.cos(phase(a, t));
    const ease = (1 - t) ** .89;
    const r = .48 + (modern ? .256 : .392) * ease + .009 * Math.sin(Math.PI * t)
      + amplitude * (.20 + .8 * ease) * (.79 * wave + .21 * Math.cos(2 * phase(a, t))) + lift;
    return [Math.sin(a) * r, blend(hem, waist, t) + .013 * ease ** 4 * wave, Math.cos(a) * r * .96];
  };
  const skirt = rig.lower, field = c.bottom;
  place(skirt, panel(18, 96,
    (u, v) => silk((u - .5) * TAU, v),
    (u, v) => {
      const ridge = Math.cos(phase((u - .5) * TAU, v));
      return -.125 * (1 - ridge) * (1 - .48 * v) + .045 * Math.max(0, ridge);
    }), field);

  // The outer silk layer has a high side opening which falls towards the
  // opposite hip and continues behind the figure.
  const opening = t => (modern ? -1.12 : -.94) + (modern ? 1.61 : 1.25) * t ** 1.33;
  const span = modern ? 2.59 : 3.65;
  const petal = mix(field, modern ? porcelain : jade, modern ? .15 : .20);
  const overlap = (u, v, lift = 0) => {
    const t0 = .038 + (modern ? .18 : .10) * (1 - u) ** 2;
    const t = blend(t0, 1, v);
    return silk(opening(t) + span * u, t, .011 + lift);
  };
  place(skirt, panel(14, 46, (u, v) => overlap(u, v),
    (u, v) => -.07 * (1 - Math.cos(phase(opening(v) + span * u, v))) * (1 - v)), petal);
  place(skirt, panel(16, 2, (u, v) => overlap(u * .008, v, .004)), mix(field, c.trim, .29));
  if (!modern) plumBranch(skirt, h, silk, c);
  // A narrow turned hem is visible from below while sitting or bowing.
  place(skirt, panel(3, 96, (u, v) => {
    const p = silk((u - .5) * TAU, 0);
    const size = .57 + .43 * v;
    return [p[0] * size, p[1] + .025 * (1 - v), p[2] * size];
  }), mix(field, 0x242333, .28));
}

const wrapBody = [[.51,.795],[.539,.817],[.548,.852],[.542,.955],[.515,1.04],
  [.464,1.16],[.378,1.257],[.295,1.331],[.206,1.392],[0,1.403]];

function silkBow(sculpt, h, map, modern, color) {
  const x = .107, y = 1.045;
  // An actual folded loop returns to the knot; the rear and front faces
  // separate in depth, leaving an opening at three-quarter angles.
  for (const side of [-1, 1]) {
    const reach = side < 0 ? .111 : .221;
    place(sculpt, panel(6, 36, (u, v) => {
      const a = u * TAU, turn = (1 - Math.cos(a)) / 2;
      const sideWidth = (v - .5) * (.027 + .091 * turn);
      return map(x + side * (reach * turn - .18 * sideWidth),
        y + .042 * turn + sideWidth, .069 + .037 * Math.sin(a));
    }, (u) => -.12 * (1 - Math.sin(u * TAU))), color);
  }
  strip(sculpt, map, [[x,y,.021],[.085,.969,.038,-.009],[.033,.907,.046,-.015],
    [modern ? .002 : -.026,.842,.056,-.021]], color, .048);
  strip(sculpt, map, [[x,y,.024],[.156,.975,.031,.008],[.214,.902,.039,.016]],
    mix(color, 0x4d2a41, .18), .039);
  const center = map(x, y, .11);
  sculpt.add(h.ball(16, 10), color, center, [.057,.044,.032], [0,0,.25]);
  blossom(sculpt, h, [center[0],center[1],center[2]+.029], modern ? .054 : .066, jade);
}

function jeogori(rig, h, c, modern) {
  const top = mix(c.top, porcelain, modern ? .12 : .37);
  const ivory = mix(c.trim, porcelain, .79), plum = mix(wine, c.accent, modern ? .33 : .12);
  const facing = mix(top, modern ? c.bottom : c.accent, modern ? .32 : .25);
  place(rig.upper, h.lathe(wrapBody, 48), top);
  const map = coatSurface(wrapBody);
  strip(rig.upper, map, [[-.04,1.125,.052,-.019],[.054,1.226,.062,-.026],
    [.145,1.332,.069,-.026],[.175,1.369,.048,-.02]], ivory, .014);
  strip(rig.upper, map, [[.149,.97,.040,.015],[.055,1.054,.062,.023],[-.073,1.178,.073,.025],
    [-.177,1.3,.07,.018],[-.198,1.36,.046,.014]], facing, .026);
  strip(rig.upper, map, [[.143,.973,.024,.01],[.064,1.067,.034,.012],[-.06,1.19,.044,.015],
    [-.163,1.31,.043,.012],[-.179,1.367,.028,.008]], ivory, .037);
  for (const arm of rig.arms) {
    const cuff = modern ? -.368 : -.416;
    place(arm.sculpt, h.lathe([[.15,cuff],[.204,cuff+.006],[.212,cuff+.026],
      [.212,cuff+.080]], 32), ivory);
    place(arm.sculpt, h.lathe([[.212,cuff+.080],[.214,cuff+.097],[.211,-.23],
      [.201,-.18],[.194,-.13],[.187,-.065],[.183,.017],[.159,.084],[.091,.138],[0,.15]], 32), top);
  }
  silkBow(rig.upper, h, map, modern, plum);
}

function hanbok(rig, h, c, modern) {
  silkSkirt(rig, h, c, modern);
  jeogori(rig, h, c, modern);
  h.socks(rig, mix(c.trim, porcelain, .65), modern ? .26 : .17);
  if (modern) {
    h.kicks(rig, c);
  } else {
    h.shoes(rig, c);
    for (const leg of rig.legs) {
      leg.sculpt.add(h.ball(14, 8), mix(c.shoes, wine, .37), [0,-.385,.322],
        [.117,.063,.081], undefined, 'leather');
    }
  }
}

const bomberBody = [[.493,.678],[.512,.692],[.522,.739],[.545,.75],[.553,.797],[.563,.823],[.586,.867],[.588,.937],
  [.556,1.04],[.493,1.16],[.403,1.26],[.293,1.342],[.205,1.397],[0,1.405]];

function removeCoveredSkin(sculpt) {
  for (const piece of sculpt.parts.get('skin') || []) piece.dispose();
  sculpt.parts.delete('skin');
}

function streetShoes(rig, h, c, loafer) {
  const sole = loafer ? c.sole : mix(c.sole, porcelain, .15);
  const vamp = mix(c.shoes, loafer ? gold : porcelain, loafer ? .11 : .32);
  for (const leg of rig.legs) {
    const shoe = leg.sculpt;
    shoe.add(h.ball(24,12), sole, [0,-.477,.077], [.219,.047,.326]);
    shoe.add(h.ball(24,14), c.shoes, [0,-.405,.068], [.213,.111,.308], undefined, 'leather');
    shoe.add(h.ball(20,12), vamp, [0,-.36,.131], [.160,.089,.192], [-.15,0,0], 'leather');
    if (loafer) {
      place(shoe, h.tube([[-.15,-.362,.174],[-.093,-.303,.169],[0,-.284,.166],
        [.093,-.303,.169],[.15,-.362,.174]], .019, 14), c.shoes, 'leather');
      shoe.add(h.ball(12,6), mix(gold,c.shoes,.35), [0,-.268,.167], [.033,.009,.015], undefined, 'metal');
    } else {
      for (const [y,z] of [[-.271,.138],[-.286,.199]]) {
        place(shoe, h.tube([[-.084,y-.025,z],[0,y-.003,z+.01],[.084,y-.025,z]], .011, 9), sole);
      }
    }
  }
}

function trousers(rig, h, c, wide, loafers) {
  removeCoveredSkin(rig.lower);
  // The crotch arches upward between the legs. Its shallow lower section
  // runs into the thigh tubes; the full seat sits under the jacket.
  place(rig.lower, panel(9,44,(u,v)=>{
    const a = (u - .5) * TAU, across = Math.sin(a), front = Math.cos(a);
    const rise = .478 + .105 * (1 - Math.abs(across)) ** 2;
    return [across*blend(.398,.498,v), blend(rise,.77,v),
      front*blend(.125,.415,v**.92)];
  }), c.bottom);
  const section = [[0,-.394],[.81,-.394],[.88,-.37],[.91,-.32],[.93,-.28],[.94,-.245],
    [.97,-.215],[.99,-.19],[1,-.165],[1,-.14],[1.01,-.105],[1.015,-.07],
    [1.02,-.034],[1,.04],[.82,.104],[0,.134]].map(([r,y]) => [r * wide,y]);
  for (const leg of rig.legs) {
    // The opaque closed trousers replace the leg and shoe last. This also
    // prevents skin breaking through the front of the knee at full stride.
    removeCoveredSkin(leg.sculpt);
    place(leg.sculpt, h.lathe(section, 28), c.bottom);
  }
  streetShoes(rig, h, c, loafers);
}

// The folded-paper crane is stitched in three pieces. Each triangle is
// subdivided before projecting it so the wings wrap the shoulder blades.
function crane(sculpt, map, c) {
  const feathers = mix(c.trim, porcelain, .86);
  const pieces = [
    [[[-.305,1.226],[-.057,.987],[.074,1.014]],mix(feathers,c.top,.18)],
    [[[-.057,.987],[.258,1.253],[.053,1.137]],feathers],
    [[[-.251,.915],[-.057,.987],[.074,1.014]],mix(feathers,c.top,.40)],
    [[[.038,1.015],[.145,1.106],[.184,1.098]],feathers],
    [[[.145,1.106],[.19,1.109],[.232,1.081]],gold],
  ];
  for (const [[a,b,c], color] of pieces) {
    place(sculpt, panel(5, 5, (u, v) => map(blend(blend(a[0],b[0],u),c[0],v),
      blend(blend(a[1],b[1],u),c[1],v), .017)), color);
  }
}

function blouson(rig, h, c, moto) {
  const ink = mix(c.top, 0x16212a, .24);
  const ivory = mix(c.trim, porcelain, moto ? .78 : .91);
  const leather = moto ? 'leather' : 'cloth', upper = rig.upper;
  place(upper, h.lathe(bomberBody.slice(0,6), 40), ink);
  place(upper, h.lathe(bomberBody.slice(5), 48), c.top, leather);
  const map = coatSurface(bomberBody), back = coatSurface(bomberBody, true);
  for (const arm of rig.arms) {
    place(arm.sculpt, h.lathe([[.141,-.437],[.16,-.433],[.165,-.416],[.174,-.37]], 28), ink);
    place(arm.sculpt, h.lathe([[.174,-.37],[.193,-.353],[.208,-.322],[.214,-.278],[.214,-.24],
      [.21,-.208],[.207,-.175],[.203,-.135],[.201,-.074],[.193,.013],[.161,.088],
      [.088,.143],[0,.159]], 32), moto ? c.top : ivory, 'leather');
  }
  const stroke = (points, radius, color, finish = leather) =>
    place(upper, h.tube(points, radius, 22), color, finish);
  if (moto) {
    // An ecru shearling collar frames a cropped black flight jacket.
    // The two collar points sit at different heights along the diagonal zip.
    for (const s of [-1,1]) {
      strip(upper, map, [[s*.211,1.162+(s+1)*.012,.008],[s*.226,1.236,.10,s*.036],
        [s*.206,1.307,.103,s*.015],[s*.178,1.37,.062,s*-.007]], ivory, .040);
    }
    const zipper = [[.129,.791], [.093,.905], [.02,1.056], [-.074,1.18], [-.157,1.293]];
    stroke(zipper.map(([x,y]) => map(x,y,.021)), .018, ink);
    stroke(zipper.map(([x,y]) => map(x,y,.036)), .008, 0xc4b9a6, 'metal');
    const pull = map(-.068,1.167,.055);
    upper.add(h.ring(.026,.008), gold, pull, [.70,1.32,.72], [0,-.16,-.20], 'metal');
    for (const s of [-1,1]) {
      stroke([[s*.34, .962],[s*.29,.912],[s*.235,.866]].map(([x,y])=>map(x,y,.02)), .016, ink);
      stroke([[s*.392,1.17],[s*.282,1.119],[s*.14,1.103],[0,1.112]].map(([x,y])=>back(x,y,.012)),
        .009, mix(c.top, c.trim, .08));
    }
  } else {
    upper.add(h.ring(.234,.043), ink, [0,1.376,0], undefined, h.flat);
    strip(upper, map, [[0,.744,.028],[0,.91,.03],[0,1.08,.029],[0,1.23,.027],[0,1.35,.022]], ink, .016);
    for (const y of [.828,.995,1.154]) {
      upper.add(h.ball(12,8), mix(gold,ivory,.51), map(0,y,.049), [.022,.023,.013], undefined, 'metal');
    }
    for (const s of [-1,1]) {
      stroke([[s*.216,.868],[s*.285,.916],[s*.342,.96]].map(([x,y])=>map(x,y,.024)),
        .016, mix(c.top,ivory,.32));
    }
    // One large free-standing chenille S leaves the wool around it visible.
    const sCurve = [[-.163,1.154],[-.213,1.176],[-.263,1.157],[-.280,1.123],
      [-.250,1.095],[-.192,1.077],[-.177,1.046],[-.211,1.012],[-.273,1.023]];
    stroke(sCurve.map(([x,y])=>map(x,y,.030)), .031, mix(c.accent,wine,.35));
    stroke(sCurve.map(([x,y])=>map(x,y,.048)), .021, ivory);
    crane(upper, back, c);
  }
  trousers(rig, h, c, moto ? .205 : .224, !moto);
}

function snowflowerDress(rig, h, c) {
  const ivory = mix(c.trim, porcelain, .32);
  // The lining peeks through each scallop. Both layers flare around the moving legs.
  function skirt(a, t, lining = false, lift = 0) {
    const flare = Math.max(0,1-t) ** .82, fold = Math.cos(10*a + .45*t);
    const radius = .468 + .057*t**3 + flare*(.220 + .042*fold + (lining ? -.031 : 0)) + lift;
    const scallop = .055*(1-Math.cos(8*a))*.5;
    return [Math.sin(a)*radius, blend((lining ? .327 : .385) + scallop*flare, .94, t), Math.cos(a)*radius*.94];
  }
  for (const lining of [true,false]) {
    place(rig.lower, panel(12,96,(u,v)=>skirt(u*TAU,v,lining),
      (u,v)=>-.10*(1-v)*(1-Math.cos(u*TAU*10+.45*v))), lining ? c.accent : c.top);
  }
  place(rig.lower, panel(2,96,(u,v)=>skirt(u*TAU,.032+.034*v,false,.005)), ivory);
  const apron = (u,v,lift=0) => {
    const side=2*u-1, hem=.14+.075*side*side-.025*Math.cos(side*Math.PI*3);
    const t=blend(hem,1,v);
    return skirt(side*blend(.48,.29,t),t,false,.012+lift);
  };
  place(rig.lower,panel(10,32,apron),ivory);
  place(rig.lower,panel(2,32,(u,v)=>apron(u,.038+.021*v,.004)),c.bottom);
  for (const a of [-.85,.85,Math.PI-.85,Math.PI+.85]) {
    const petal = (x, y) => skirt(a+x,.29+y,false,.010);
    for (let i=0; i<6; i++) {
      const theta=i*TAU/6;
      const point=(radius,turn=0)=>petal(radius*Math.sin(theta+turn),radius*Math.cos(theta+turn));
      place(rig.lower,h.tube([point(0),point(.068),point(.125)],.0065,6),ivory);
      place(rig.lower,h.tube([point(.096,-.32),point(.068),point(.096,.32)],.005,6),ivory);
    }
  }
  const front = coatSurface(wrapBody), back = coatSurface(wrapBody,true);
  place(rig.upper,h.lathe(wrapBody,48),c.top);
  strip(rig.upper,front,[[0,.816,.105],[0,1.05,.127],[0,1.26,.125],[0,1.37,.087]],ivory,.018);
  for (const side of [-1,1]) {
    strip(rig.upper,front,[[side*.028,.95,.028],[side*.093,1.18,.034],[side*.192,1.34,.039]],c.accent,.035);
    strip(rig.upper,back,[[side*.026,.94,.034],[side*.12,1.18,.038],[side*.19,1.33,.041]],ivory,.031);
  }
  for (const arm of rig.arms) {
    place(arm.sculpt,h.lathe([[.134,-.18],[.182,-.17],[.187,-.142]],28),ivory);
    place(arm.sculpt,h.lathe([[.187,-.142],[.211,-.123],[.214,-.049],[.197,.035],[.139,.105],[0,.145]],32),c.top);
  }
  // Fit the sash and its tails to the skirt so they continue across the waist seam.
  place(rig.lower,panel(4,80,(u,v)=>skirt(u*TAU,.83+.13*v,false,.022)),c.accent);
  for (const backBow of [false,true]) {
    const map = (x,t,lift) => skirt((backBow ? Math.PI : 0)+x,t,false,lift);
    for (const side of [-1,1]) {
      const reach = backBow ? .75 : .52;
      place(rig.lower,panel(7,28,(u,v)=>{
        const turn = TAU*u, spread=(1-Math.cos(turn))*.5;
        return map(side*(.022+reach*spread),.85+.06*spread+(v-.5)*(.095+.19*spread),.097+.060*Math.sin(turn));
      },u=>-.34*(.5-.5*Math.sin(u*TAU))),c.accent);
      place(rig.lower,panel(16,8,(u,v)=>{
        const w=2*u-1, end=backBow ? .36 : .47;
        return map(side*(.037+.205*v)+w*(.031+.068*v),
          .85-(.85-end)*v+.054*(1-Math.abs(w))*v**6, .052+.018*(1-w*w));
      }),c.accent);
    }
    rig.lower.add(h.ball(14,8),mix(c.accent,ivory,.17),map(0,.85,.143),[.055,.048,.036]);
  }
  blossom(rig.upper,h,front(0,1.255,.055),.065,ivory);
  schoolShoes(rig,h,c,ivory,true);
}

export function dressFinal(rig, look, colors, helpers) {
  switch (look.outfit) {
    case 'hanbokSkirt': hanbok(rig, helpers, colors, false); return true;
    case 'modernHanbok': hanbok(rig, helpers, colors, true); return true;
    case 'varsity': blouson(rig, helpers, colors, false); return true;
    case 'leather': blouson(rig, helpers, colors, true); return true;
    case 'dress': snowflowerDress(rig, helpers, colors); return true;
    default: return dressGpt(rig, look, colors, helpers);
  }
}
