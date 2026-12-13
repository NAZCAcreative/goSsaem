/* eslint-disable */
// Generated from public/dev/avatar-best/wardrobe.js by scripts/sync-character3d.cjs. Edit that file, then run the script.
import * as THREE from 'three';
import { dressGpt, schoolShoes } from './wardrobe-base.js';
import { facePoint } from './hair-base.js';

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

// A pointed silk stitch laid onto the garment itself. It stays on the fold in
// profile, unlike embroidery painted onto a flat card in front of the coat.
function stitchedLeaf(sculpt, map, x, y, dx, dy, width, color, lift = .026) {
  const length = Math.hypot(dx,dy);
  place(sculpt, panel(8,4,(u,v)=>{
    const w = (2*u-1)*width*Math.sin(Math.PI*v)**.75;
    return map(x+dx*v-dy/length*w,y+dy*v+dx/length*w,lift+.003*(1-Math.abs(2*u-1)));
  }, u=>-.14*u),color);
}

function lotus(sculpt,h,map,x,y,size,c) {
  const petal = mix(c.trim,0xf3a6a4,.64), leaf = mix(c.bottom,0x85ad82,.62);
  const point = (a,b) => map(x+a*size,y+b*size,.026);
  place(sculpt,h.tube([point(-.40,-1.15),point(.04,-.81),point(0,-.32),point(0,0)],size*.043,12),leaf);
  stitchedLeaf(sculpt,map,x,y-.60*size,-.61*size,.16*size,.12*size,leaf);
  stitchedLeaf(sculpt,map,x,y-.42*size,.51*size,.27*size,.12*size,leaf);
  for (const turn of [-1.04,1.04,-.56,.56,0]) {
    stitchedLeaf(sculpt,map,x,y,Math.sin(turn)*size,Math.cos(turn)*size,.20*size,
      mix(petal,porcelain,.12+.37*Math.abs(turn)),.029+.007*(1-Math.abs(turn)));
  }
}

// The lower layers share a surface with their woven borders and embroidery.
// Hwarot opens over the skirt, dangui rises at each side, and the officer's
// long robe hangs in narrow folds above a pair of trousers.
function courtLayers(rig,h,c,style) {
  const official = style === 'craneDallyeong', bridal = style === 'lotusHwarot';
  const hem = official ? .245 : .19, waist = .958;
  const cloth = (a,t,lift=0) => {
    const fold = Math.cos((official ? 8 : 12)*a+.40*t);
    const flare = (1-t)**.88;
    const radius = .505+flare*((official ? .100 : .285)+.034*fold)+lift;
    const vent = official ? .090*Math.abs(Math.sin(a))**16*(1-t)**3 : 0;
    return [radius*Math.sin(a),blend(hem,waist,t)+.012*flare*fold+vent,radius*Math.cos(a)*.94];
  };
  const cut = (u,v) => cloth(u*TAU,v);
  place(rig.lower,panel(18,96,cut,(u,v)=>-.14*(1-v)*(1-Math.cos((official?8:12)*u*TAU+.40*v))),
    official ? c.top : c.bottom,'silk');
  place(rig.lower,panel(3,96,(u,v)=>cloth(u*TAU,.018+.048*v,.005)),mix(official?c.top:c.bottom,c.accent,.12));
  if (official) return;
  place(rig.lower,panel(2,96,(u,v)=>cloth(u*TAU,.082+.014*v,.007)),mix(gold,c.bottom,.40));
  for (const center of [0,Math.PI]) {
    const halfWidth = bridal ? 1.22 : 1.54;
    const overlay = (a,t,lift=0) => {
      const edge = Math.abs(a)/halfWidth;
      const bottom = bridal ? .17+.025*edge : .31+.43*edge**2.5;
      return cloth(center+a,blend(bottom,1,t),.030+lift);
    };
    // A narrow opening splits the front of the wedding coat. The back is one panel.
    const gap = bridal && center===0 ? .105 : 0;
    for (const [left,right] of gap ? [[-1,0],[0,1]] : [[-1,1]]) {
      const at = (u,v,lift=0)=> {
        const slit = gap*(1-.75*v);
        return overlay(blend(left ? -halfWidth : slit,right ? halfWidth : -slit,u),v,lift);
      };
      place(rig.lower,panel(14,48,at,(u,v)=>-.10*(1-v)*(1-Math.cos(6*u*Math.PI))),c.top,'silk');
      place(rig.lower,panel(2,48,(u,v)=>at(u,.031*v,.004)),mix(c.top,c.accent,.48));
    }
    if (bridal) {
      for (const side of [-1,1]) {
        const branch = [[.15,.105],[.39,.165],[.64,.275],[.79,.43],[.94,.57]];
        place(rig.lower,h.tube(branch.map(([a,t])=>overlay(side*a,t,.025)),.007,18),gold);
        lotus(rig.lower,h,overlay,side*.43,.30,.18,c);
        lotus(rig.lower,h,overlay,side*.85,.54,.125,c);
        stitchedLeaf(rig.lower,overlay,side*.63,.28,side*.30,.035,.031,jade);
        stitchedLeaf(rig.lower,overlay,side*.74,.39,-side*.14,.14,.030,jade);
      }
    } else {
      for (const side of [-1,1]) {
        stitchedLeaf(rig.lower,overlay,side*.25,.17,side*.13,.14,.026,gold);
        stitchedLeaf(rig.lower,overlay,side*.29,.21,side*.15,.04,.022,gold);
      }
      if (center===0) {
        // A knotted cord, a carved jade bead and a silk tassel fall from the tie.
        const at=(a,t)=>cloth(a,t,.067);
        place(rig.lower,h.tube([at(.25,.97),at(.32,.83),at(.39,.71)],.009,12),c.accent);
        const stone=at(.39,.68);
        rig.lower.add(h.ball(16,10),gold,stone,[.041,.049,.023],[0,.39,0],'metal');
        rig.lower.add(h.ball(16,10),0x72b4a5,cloth(.39,.68,.085),[.032,.039,.018],[0,.39,0],'enamel');
        for (const lean of [-.047,0,.047]) {
          place(rig.lower,h.tube([at(.39,.63),at(.40+lean*.5,.48),at(.43+lean,.32)],.009,10),
            mix(c.accent,porcelain,(lean+.047)*2));
        }
      }
    }
  }
}

function courtSleeves(rig,c,style) {
  const bridal=style==='lotusHwarot', official=style==='craneDallyeong';
  const white=mix(c.trim,porcelain,.66);
  const drape = bridal ? .092 : official ? .056 : .027;
  const shape = n=>Math.sign(n)*Math.abs(n)**(bridal ? .66 : .91);
  const depth = bridal ? .86 : .96;
  for (const arm of rig.arms) {
    const section = (lo,hi,color) => {
      place(arm.sculpt,panel(7,36,(u,v)=>{
        const a=u*TAU, t=blend(lo,hi,v), y=blend(-.425,.138,t);
        const shoulder=Math.sqrt(Math.max(0,1-((Math.max(0,t-.70))/.30)**2));
        const r=(.167+drape*(1-t)**1.35)*shoulder;
        return [r*shape(Math.sin(a)),y,r*shape(Math.cos(a))*depth];
      }),color,'silk');
    };
    if (bridal) {
      section(0,.19,white); section(.19,.235,c.accent); section(.235,.282,0xe6b34d);
      section(.282,.33,c.bottom); section(.33,1,c.top);
    } else {
      const cuff = official ? .055 : .144;
      section(0,cuff,official ? c.accent : white);
      section(cuff,1,c.top);
    }
    place(arm.sculpt,panel(2,36,(u,v)=>{
      const a=u*TAU, r=blend(.125,.167+drape,v);
      return [r*shape(Math.sin(a)),-.421-.004*v,r*shape(Math.cos(a))*depth];
    }),mix(c.top,c.accent,.38));
  }
}

function craneBadge(sculpt,h,map,c) {
  const field=mix(c.top,0x152e3a,.61);
  for (const [width,height,offset,color] of [[.195,.136,.026,gold],[.183,.125,.036,field]]) {
    place(sculpt,panel(12,16,(u,v)=>map((2*u-1)*width,1.12+(2*v-1)*height,offset)),color);
  }
  const thread=(points,color,radius=.006)=>place(sculpt,h.tube(points.map(([x,y])=>map(x,y,.052)),radius,10),color);
  for (const side of [-1,1]) {
    const x=side*.081, y=1.105+(side>0 ? .020 : -.015);
    for (const [reach,rise] of [[.080,.025],[.076,.046],[.059,.071]]) {
      stitchedLeaf(sculpt,map,x,y,side*reach,rise,.016,porcelain,.054);
    }
    stitchedLeaf(sculpt,map,x+side*.047,y-.028,-side*.078,.037,.021,porcelain,.056);
    thread([[x-side*.019,y+.004],[x-side*.048,y+.033],[x-side*.036,y+.061],[x-side*.051,y+.072]],porcelain,.008);
    thread([[x-side*.051,y+.072],[x-side*.074,y+.064]],gold,.005);
    thread([[x+side*.013,y-.012],[x+side*.060,y-.045],[x+side*.084,y-.047]],gold,.004);
    thread([[side*.16,1.032],[side*.115,1.045],[side*.072,1.034],[side*.030,1.049]],0x7baaa4);
  }
}

function roundCollar(sculpt,color) {
  const collar=(u,v)=>{
    const a=TAU*u, y=1.382-.050*v-.048*(1+Math.cos(a))/2;
    const [, , z]=coatSurface(wrapBody)(0,y,.012);
    return [z*Math.sin(a),y,z*Math.cos(a)];
  };
  place(sculpt,panel(4,48,collar),color);
}

function courtHanbok(rig,h,c,style) {
  const official=style==='craneDallyeong', bridal=style==='lotusHwarot';
  if (official) h.trousers(rig,c.bottom,.27,.17);
  courtLayers(rig,h,c,style);
  courtSleeves(rig,c,style);
  place(rig.upper,h.lathe(wrapBody,48),c.top,'silk');
  const map=coatSurface(wrapBody);
  if (official) {
    roundCollar(rig.upper,mix(c.trim,c.top,.26));
    craneBadge(rig.upper,h,map,c); craneBadge(rig.upper,h,coatSurface(wrapBody,true),c);
    place(rig.upper,h.lathe([[.553,.848],[.560,.857],[.556,.918],[.546,.925]],48),c.accent);
    for (let i=0;i<12;i++) {
      const a=i*TAU/12;
      rig.upper.add(h.ball(12,8),gold,[.560*Math.sin(a),.885,.560*Math.cos(a)],[.043,.026,.012],[0,a,0],'metal');
    }
  } else {
    strip(rig.upper,map,[[.015,1.18,.032],[.125,1.28,.045],[.177,1.366,.04]],porcelain,.030);
    strip(rig.upper,map,[[.155,1.01,.039],[.052,1.14,.054],[-.075,1.26,.058],[-.176,1.367,.043]],c.accent,.031);
    strip(rig.upper,map,[[.153,1.019,.021],[.047,1.15,.029],[-.081,1.272,.030],[-.182,1.371,.023]],porcelain,.044);
    silkBow(rig.upper,h,map,false,c.accent);
    if (bridal) {
      const back=coatSurface(wrapBody,true);
      lotus(rig.upper,h,back,0,1.104,.116,c);
      for(const side of [-1,1]) lotus(rig.upper,h,map,side*.273,1.136,.069,c);
    }
  }
  h.socks(rig,official ? c.shoes : porcelain,official ? .29 : .19);
  for (const leg of rig.legs) {
    const shoe = leg.sculpt;
    shoe.add(h.ball(24,12),c.sole,[0,-.483,.084],[.208,.044,.314]);
    shoe.add(h.ball(24,14),c.shoes,[0,-.408,.093],[.203,.125,.319],undefined,'leather');
    if (!official) {
      place(shoe,h.tube([[-.155,-.376,.235],[-.091,-.363,.326],[0,-.345,.382],
        [.091,-.363,.326],[.155,-.376,.235]],.012,16),mix(c.trim,c.shoes,.42));
      shoe.add(h.ball(14,10),mix(c.shoes,c.trim,.22),[0,-.39,.354],[.072,.057,.080],[-.22,0,0]);
    }
  }
}

export const courtOutfits = ['lotusHwarot','jadeDangui','craneDallyeong'];

// Hem height and extra flare at the hem are in the same units as the moving hips.
export const roleHanbok = {
  apothecary: { hem: .43, flare: .11, trousers: true, sleeve: .185 },
  banquetGisaeng: { hem: .17, flare: .36, sleeve: .245, silk: true },
  courtConductor: { hem: .22, flare: .14, trousers: true, sleeve: .225, silk: true },
  courtMudong: { hem: .35, flare: .21, trousers: true, sleeve: .205, silk: true },
  villageTutor: { hem: .24, flare: .17, trousers: true, sleeve: .232 },
  packMerchant: { hem: .62, flare: .055, trousers: true, sleeve: .18 },
  needleworker: { hem: .29, flare: .28, sleeve: .184 },
  courtPainter: { hem: .41, flare: .12, trousers: true, sleeve: .181 },
  tavernKeeper: { hem: .34, flare: .26, sleeve: .185 },
  porcelainPotter: { hem: .62, flare: .05, trousers: true, sleeve: .18 },
};

function roleSleeves(rig,h,c,id,cut) {
  const finish=cut.silk ? 'silk' : 'cloth';
  const rolled=id==='porcelainPotter' || id==='tavernKeeper';
  const end=rolled ? -.255 : -.40;
  const armColor=id==='courtMudong' ? c.bottom : id==='packMerchant' ? c.trim : c.top;
  for (const arm of rig.arms) {
    const r=cut.sleeve;
    arm.sculpt.add(h.lathe([[r*.90,end],[r,end+.014],[r,end+.075],[.181,-.05],[.15,.081],[.09,.128],[0,.145]],32),armColor,undefined,undefined,undefined,finish);
    arm.sculpt.add(h.lathe([[r*.91,end-.010],[r+.005,end],[r+.005,end+.064],[r,end+.071]],32),c.trim);
    const bands=id==='banquetGisaeng' ? [0xe6b75b,0xe28d97,0x94bc99,0x849cc8,0xf4e9d7]
      : id==='courtMudong' ? [mix(c.top,porcelain,.28)] : [];
    bands.forEach((color,i)=>{
      const at=(a,t)=>{
        const width=.123+.052*t;
        return [Math.sin(a)*width+arm.side*.034*t*t,end-.005-.30*t,
          .105*Math.cos(a)+.05-.073*t+.024*Math.sin(2*a+.8)*t];
      };
      place(arm.sculpt,panel(4,32,(u,v)=>at(u*TAU,(i+v)/bands.length)),color,finish);
    });
  }
}

function workApron(rig,cloth,color,wide) {
  const apron=(u,v,lift=0)=>{
    const side=2*u-1, t=blend(.12+.09*side**2,.92,v);
    return cloth(side*blend(wide ? 1.14 : .82,.72,t),t,.026+lift);
  };
  place(rig.lower,panel(14,32,apron),color);
  place(rig.lower,panel(2,32,(u,v)=>apron(u,.04+.027*v,.004)),mix(color,porcelain,.57));
}

function roleDetails(rig,h,c,id,cloth,front) {
  const ink=0x383841, paper=0xf6e7ca, wood=0x9f6941;
  const upper=rig.upper, lower=rig.lower;
  const stick=(sculpt,points,r,color)=>place(sculpt,h.tube(points,r,12),color);
  const box=(sculpt,color,center,size,rotation)=>sculpt.add(new THREE.BoxGeometry(...size),color,center,undefined,rotation);
  const handheld=new h.Sculpt('cloth');
  switch (id) {
    case 'apothecary': {
      strip(upper,front,[[-.25,1.32,.030],[-.12,1.14,.033],[.10,.98,.035],[.34,.84,.037]],wood,.049);
      const at=cloth(.69,.61,.044);
      lower.add(h.ball(20,12),c.accent,at,[.169,.164,.089],[0,.55,.12]);
      box(lower,paper,[at[0]+.042,at[1]+.016,at[2]+.075],[.055,.107,.012],[0,.50,-.09]);
      for (const [y,angle] of [[-.102,-.24],[.007,.12]]) {
        box(handheld,paper,[.024,y,.105],[.221,.103,.152],[.12,.14,angle]);
        box(handheld,0xad6954,[.025,y,.109],[.026,.107,.155],[.12,.14,angle]);
      }
      stitchedLeaf(upper,front,-.28,1.09,.082,.098,.029,0x597958,.048);
      stitchedLeaf(upper,front,-.28,1.09,-.061,.066,.025,0x719066,.048);
      break;
    }
    case 'banquetGisaeng': {
      // The blue underskirt peeks out where the red outer hem lifts at one hip.
      place(lower,panel(7,72,(u,v)=>{
        const a=u*TAU, hem=.07+.125*(.5+.5*Math.sin(a))**3;
        return cloth(a,hem*v,.006);
      }),0x405a84,'silk');
      plumBranch(lower,h,cloth,c);
      for (const a of [.84,2.31,3.64,5.31]) lotus(lower,h,cloth,a,.23,.13,c);
      const fan=(a,t)=>[.048+.33*t*Math.sin(a+.96),-.09+.33*t*Math.cos(a+.96),.174+.024*Math.cos(12*a)*t];
      place(handheld,panel(7,44,(u,v)=>fan((u-.5)*2.46,.22+.78*v)),mix(c.trim,0xffc1c0,.52),'silk');
      for(let j=0;j<=8;j++){const a=(j/8-.5)*2.46;stick(handheld,[fan(a,0),fan(a,.52),fan(a,.97)],.0065,wood);}
      silkBow(upper,h,front,false,c.accent);
      break;
    }
    case 'courtConductor': {
      // The six leaves of the bak meet at the cord and spread at the tips.
      for(let i=0;i<6;i++){
        const a=(i-2.5)*.138;
        box(handheld,mix(wood,gold,i*.093),[.02+.168*Math.sin(a),-.091+.168*Math.cos(a),.12+i*.003],
          [.050,.345,.018],[0,0,-a]);
      }
      handheld.add(h.ball(10,8),c.accent,[.02,-.086,.145],[.039,.030,.024]);
      strip(upper,front,[[0,.86,.045],[0,1.04,.033],[0,1.18,.020]],c.accent,.058);
      break;
    }
    case 'courtMudong': {
      for(const side of [-1,1]){
        strip(upper,front,[[side*.28,.85,.049],[side*.26,1.07,.045],[side*.19,1.28,.037]],
          mix(c.accent,gold,.6),.043);
        place(lower,panel(12,6,(u,v)=>cloth(side*(.11+.42*v)+(u-.5)*.16,.91-.68*v,.029)),c.accent,'silk');
      }
      upper.add(h.ball(14,10),gold,front(0,1.18,.084),[.080,.071,.024],undefined,'metal');
      break;
    }
    case 'villageTutor': {
      const tilt=[-.16,.13,-.12];
      box(handheld,paper,[.045,-.09,.116],[.259,.293,.055],tilt);
      box(handheld,0x527887,[.05,-.09,.151],[.269,.301,.022],tilt);
      for(let i=0;i<4;i++) box(handheld,paper,[-.054,-.184+i*.052,.172],[.038,.011,.014],tilt);
      box(handheld,paper,[.108,-.028,.160],[.045,.105,.017],tilt);
      break;
    }
    case 'packMerchant': {
      const back=coatSurface(wrapBody,true);
      for(const side of [-1,1]){
        strip(upper,front,[[side*.34,.85,.035],[side*.27,1.14,.046],[side*.19,1.32,.040]],wood,.032);
        strip(upper,back,[[side*.34,.85,.035],[side*.26,1.16,.045],[side*.19,1.32,.040]],wood,.028);
      }
      upper.add(h.ball(28,16),c.accent,[0,1.08,-.447],[.42,.36,.30],[0,0,.13]);
      for(const side of [-1,1]){
        stick(upper,[[side*.04,1.38,-.44],[side*.20,1.29,-.65],[side*.29,1.03,-.70],[side*.20,.85,-.57]],.021,paper);
        upper.add(h.ball(12,8),mix(c.accent,paper,.25),[side*.087,1.417,-.44],[.11,.054,.067],[0,0,side*.44]);
      }
      break;
    }
    case 'needleworker': {
      workApron(rig,cloth,mix(c.bottom,porcelain,.24),false);
      const tiles=[c.accent,c.top,0xd9b77b,0xa0b69d,0xae8c9d,paper];
      tiles.forEach((color,i)=>place(lower,panel(4,6,(u,v)=>cloth(-.56+((i%3)+u)*.35,.30+(Math.floor(i/3)+v)*.16,.045)),color));
      handheld.add(h.lathe([[.089,-.105],[.09,-.079],[.060,-.066],[.060,.054],[.089,.069],[.089,.091]],20),wood,[0,-.072,.125]);
      handheld.add(h.lathe([[.065,-.064],[.078,-.051],[.077,.043],[.064,.059]],24),c.accent,[0,-.072,.125]);
      break;
    }
    case 'courtPainter': {
      const back=coatSurface(wrapBody,true);
      stick(upper,[back(-.24,.86,.029),back(-.19,1.01,.030),back(-.14,1.13,.032)],.009,mix(c.accent,ink,.42));
      for(const [x,y,dx,dy] of [[-.20,.97,-.09,.06],[-.18,1.02,.10,.04],[-.16,1.08,-.06,.08]]){
        stitchedLeaf(upper,back,x,y,dx,dy,.018,c.accent,.036);
      }
      const tilt=[0,0,-.32];
      handheld.add(h.lathe([[0,-.20],[.014,-.18],[.015,.11],[.022,.13],[.030,.16],[.023,.19],[0,.255]],18),
        wood,[.034,-.048,.115],undefined,tilt);
      handheld.add(h.lathe([[.017,.119],[.032,.155],[.024,.19],[0,.256]],18),ink,[.034,-.048,.115],undefined,tilt);
      const at=cloth(.63,.62,.075);
      lower.add(h.lathe([[.052,-.20],[.056,-.18],[.056,.18],[.052,.20]],20),paper,at,undefined,[0,0,-.35]);
      lower.add(h.lathe([[.058,-.026],[.058,.026]],20),c.accent,at,undefined,[0,0,-.35]);
      break;
    }
    case 'tavernKeeper': {
      workApron(rig,cloth,mix(paper,c.top,.17),true);
      stick(handheld,[[0,-.26,.15],[.015,-.11,.116],[.046,.11,.095]],.020,wood);
      handheld.add(h.ball(20,12),wood,[.004,-.29,.15],[.084,.088,.045],[.29,0,0]);
      handheld.add(h.ball(16,10),0x80513a,[.004,-.29,.188],[.066,.065,.012],[.29,0,0]);
      break;
    }
    case 'porcelainPotter': {
      workApron(rig,cloth,c.accent,true);
      const jar=[[.057,-.136],[.097,-.116],[.135,-.069],[.148,.002],[.127,.074],
        [.063,.107],[.053,.126],[.061,.141],[.045,.142],[.044,.122]];
      handheld.add(h.lathe(jar,36),0xe2ecdf,[.055,-.089,.167],undefined,undefined,'enamel');
      handheld.add(h.lathe([[.144,-.034],[.149,-.012]],36),0x548299,[.055,-.089,.167],undefined,undefined,'enamel');
      break;
    }
  }
  const prop=handheld.build();
  if(prop) {
    prop.rotation.y=-.53;
    prop.scale.setScalar(1.20);
    prop.position.set(.044,-.018,.025);
    rig.arms[1].handProp=prop;
  }
}

function dressRole(rig,h,c,id) {
  const cut=roleHanbok[id], finish=cut.silk ? 'silk' : 'cloth';
  if(cut.trousers) h.trousers(rig,c.bottom,.28,.204);
  const cloth=(a,t,lift=0)=>{
    const fold=Math.cos((cut.trousers ? 8 : 12)*a+.36*t), flare=(1-t)**.88;
    const r=.505+flare*(cut.flare+.026*fold)+lift;
    return [r*Math.sin(a),blend(cut.hem,.959,t)+.013*flare*fold,r*.96*Math.cos(a)];
  };
  const field=cut.trousers && id!=='courtMudong' ? c.top : c.bottom;
  place(rig.lower,panel(14,72,(u,v)=>cloth(u*TAU,v),(u,v)=>-.095*(1-v)*(1-Math.cos(12*TAU*u))),field,finish);
  for(const [t,width,color] of [[.028,.039,mix(field,c.accent,.54)],[.090,.015,mix(field,c.trim,.51)],[.85,.13,c.accent]]){
    place(rig.lower,panel(2,72,(u,v)=>cloth(u*TAU,t+width*v,.009)),color,finish);
  }
  const front=coatSurface(wrapBody);
  place(rig.upper,h.lathe(wrapBody,48),c.top,finish);
  if (id==='courtConductor') {
    roundCollar(rig.upper,mix(c.top,c.trim,.27));
  } else {
    strip(rig.upper,front,[[0,1.12,.038],[.105,1.25,.042],[.177,1.367,.035]],c.trim,.026);
    strip(rig.upper,front,[[.18,1.015,.042],[.053,1.15,.056],[-.081,1.273,.057],[-.179,1.367,.045]],c.accent,.029);
    strip(rig.upper,front,[[.177,1.026,.017],[.043,1.16,.021],[-.089,1.28,.022],[-.185,1.369,.018]],porcelain,.040);
  }
  place(rig.upper,h.lathe([[.552,.844],[.557,.856],[.554,.897],[.550,.905]],48),
    id==='courtConductor' ? 0x3c3439 : c.accent,finish);
  roleSleeves(rig,h,c,id,cut);
  roleDetails(rig,h,c,id,cloth,front);
  h.socks(rig,id==='courtConductor' ? c.shoes : c.trim,id==='courtConductor' ? .29 : .20);
  h.shoes(rig,c);
}

function clothCoat(rig, h, color, hem) {
  const profile = [[.53,hem],[.56,hem+.024],[.548,.852], ...wrapBody.slice(3)];
  place(rig.upper, h.lathe(profile,40), color);
  return coatSurface(profile);
}

function belt(rig,h,front,color) {
  place(rig.upper,h.lathe([[.542,.843],[.567,.848],[.568,.92],[.553,.931]],64),color);
  for (const side of [-1,1]) {
    strip(rig.upper,front,[[.035,.89,.031],[.035+side*.065,.81,.037],
      [.035+side*.115,side<0 ? .71 : .74,.039,side*.015]],color,.050);
  }
  rig.upper.add(h.ball(16,10),color,front(.035,.884,.070),[.068,.049,.032],[0,0,.28]);
}

function dobok(rig,h,c) {
  const front=clothCoat(rig,h,c.top,.648);
  for(const side of [-1,1]) {
    strip(rig.upper,front,[[0,1.077,.035],[side*.105,1.20,.058,side*.023],
      [side*.191,1.348,.047,side*.015]],c.trim,.032);
  }
  belt(rig,h,front,c.accent);
  h.sleeves(rig,c.top,undefined,.238,.182);
  // Straight, open trouser hems leave the bare feet visible.
  place(rig.lower,h.lathe([[0,.41],[.34,.43],[.49,.54],[.49,.77]],36),c.bottom);
  for(const leg of rig.legs) {
    place(leg.sculpt,h.lathe([[.164,-.331],[.211,-.331],[.215,-.31],[.207,-.19],
      [.218,-.09],[.217,.035],[.178,.095],[0,.12]],36),c.bottom);
  }
}

function seolbim(rig,h,c,skirt) {
  if (skirt) silkSkirt(rig,h,c,false);
  else {
    h.trousers(rig,c.bottom,.25,.219);
    place(rig.upper,h.lathe([[.502,.703],[.521,.72],[.53,.81],[.513,.845]],40),c.bottom);
  }
  jeogori(rig,h,c,false);
  const bands=[0xf7ce73,0xe88c95,0x84bcc3,0xc39cce,0xf7ece0];
  for(const arm of rig.arms) {
    bands.forEach((color,i)=>{
      const y=-.414+i*.069;
      place(arm.sculpt,h.lathe([[.215,y],[.217,y+.005],[.217,y+.069]],32),color);
    });
  }
  if(!skirt) {
    const pouch=mix(c.accent,wine,.44);
    rig.upper.add(h.ball(20,14),pouch,[.26,.779,.461],[.133,.142,.080]);
    place(rig.upper,h.tube([[.20,.875,.486],[.26,.854,.519],[.322,.869,.47]],.014),gold);
  }
  h.socks(rig,porcelain); h.shoes(rig,c);
}

function attachHand(rig,prop) {
  const mesh=prop.build();
  mesh.rotation.y=-.58;
  mesh.position.set(.058,-.026,.076);
  rig.arms[1].handProp=mesh;
}

function pungmul(rig,h,c) {
  const front=clothCoat(rig,h,c.top,.70), back=coatSurface(wrapBody,true);
  h.trousers(rig,c.bottom,.21,.225);
  h.sleeves(rig,c.top,c.trim,.234,.175);
  for(const map of [front,back]) {
    strip(rig.upper,map,[[-.20,1.34,.055],[-.10,1.20,.066],[.11,1.01,.067],[.29,.875,.06]],0x3c6da4,.029);
    strip(rig.upper,map,[[.20,1.34,.053],[.104,1.21,.060],[-.11,1.014,.063],[-.29,.875,.059]],0xe5b746,.043);
  }
  belt(rig,h,front,0xc74843);
  h.socks(rig,c.trim); h.shoes(rig,c);
  const drum=new h.Sculpt('cloth');
  drum.add(h.lathe([[.031,-.16],[.031,.085]],16),0x94643c,[.015,-.09,.09]);
  drum.add(new THREE.CylinderGeometry(.207,.207,.103,36),0xad6447,[.015,.139,.099],undefined,[Math.PI/2,0,0]);
  for (const z of [.045,.154]) drum.add(h.ball(28,12),porcelain,[.015,.139,z],[.196,.196,.013]);
  attachHand(rig,drum);
}

function haenyeo(rig,h,c) {
  const front=clothCoat(rig,h,c.top,.67);
  h.sleeves(rig,c.top,undefined,.119,.16);
  h.trousers(rig,c.bottom,.09,.201);
  // A high wrap waist and a row of cloth ties over the water jacket.
  place(rig.upper,h.lathe([[.526,.663],[.574,.679],[.576,.712],[.571,.805],[.558,.853],[.543,.857]],48),c.bottom);
  strip(rig.upper,front,[[.16,.864,.016],[.10,1.03,.019],[.03,1.19,.020],[-.14,1.342,.028]],c.trim,.031);
  for(const y of [.94,1.05]) strip(rig.upper,front,[[.10,y,.029],[.18,y+.015,.018]],c.accent,.042);
  const gear=new h.Sculpt('cloth'), cord=0x476961, cx=.17, cz=.14;
  gear.add(h.ball(28,16),0xe7953e,[cx,-.077,cz],[.186,.166,.166]);
  for(const side of [-1,1]) {
    place(gear,h.tube([[.008,-.05,.04],[cx+side*.13,.057,cz],[cx+side*.166,-.09,cz+.013],
      [cx+side*.103,-.203,cz]],.013),cord);
  }
  const net=(angle,t)=>{
    const r=.022+.119*Math.sin(Math.PI*t)**.72+.065*(1-t);
    return [cx+r*Math.sin(angle),-.194-.259*t,cz+r*Math.cos(angle)];
  };
  for(let i=0;i<8;i++) for(const winding of [-1,1]) {
    const points=Array.from({length:9},(_,j)=>net(i*TAU/8+winding*j/8*1.34,j/8));
    place(gear,h.tube(points,.008,12),cord);
  }
  attachHand(rig,gear);
}

function chwita(rig,h,c) {
  const front=clothCoat(rig,h,c.top,.75);
  place(rig.lower,h.pleated([[.63,.30],[.674,.33],[.65,.44],[.53,.76],[.50,.9]],12,.049,[.30,.9]),c.top);
  strip(rig.upper,front,[[.17,1.024,.041],[-.035,1.21,.055],[-.185,1.36,.044]],c.trim,.036);
  belt(rig,h,front,c.accent);
  h.sleeves(rig,c.top,c.trim,.24,.19);
  h.trousers(rig,c.bottom,.22,.18); h.shoes(rig,c);
  const horn=new h.Sculpt('cloth');
  const tilt=[.72,0,-.42], pos=[.045,-.09,.14];
  horn.add(h.lathe([[.014,-.18],[.022,-.13],[.033,.06],[.047,.13]],20),0x88532f,pos,undefined,tilt);
  horn.add(h.lathe([[.044,.10],[.053,.14],[.08,.197],[.135,.24],[.136,.254],[.122,.254],[.049,.165]],32),gold,pos,undefined,tilt,'metal');
  attachHand(rig,horn);
}

function seungmu(rig,h,c) {
  place(rig.lower,h.pleated([[.75,.20],[.79,.218],[.765,.32],[.67,.52],[.57,.74],[.49,.94]],9,.027,[.20,.94]),c.bottom);
  const front=clothCoat(rig,h,c.top,.67);
  const sash=[[.19,1.35,.080],[.11,1.23,.093],[-.09,1.01,.100],[-.31,.80,.086]];
  strip(rig.upper,front,sash,c.accent,.030);
  strip(rig.upper,coatSurface(wrapBody,true),sash,c.accent,.030);
  for(const arm of rig.arms) {
    const profile=[[.166,-.95],[.218,-.946],[.226,-.927],[.216,-.58],[.194,-.33],[.18,-.10],[.179,.02],[.14,.10],[0,.15]];
    place(arm.sculpt,h.lathe(profile,36),c.top);
    place(arm.sculpt,h.lathe([[.221,-.925],[.227,-.916],[.225,-.899]],36),c.trim);
  }
  h.socks(rig,porcelain); h.shoes(rig,c);
}

const koreanWardrobe = { dobok, saekdongChima:(r,h,c)=>seolbim(r,h,c,true), saekdongBaji:(r,h,c)=>seolbim(r,h,c,false),
  pungmul, haenyeo, chwita, seungmu };
export const koreanOutfits=Object.keys(koreanWardrobe);

function lectureJacket(rig,h,c,knit) {
  const front=clothCoat(rig,h,c.top,knit ? .70 : .63);
  h.sleeves(rig,c.top,knit ? mix(c.top,c.bottom,.30) : porcelain,.30,.18);
  trousers(rig,h,c,knit ? .214 : .197,true);
  const depth=knit ? 1.00 : .985;
  strip(rig.upper,front,[[0,depth,.015],[0,1.19,.134],[0,1.36,.162]],porcelain,.022);
  for(const side of [-1,1]) {
    const lapel=knit
      ? [[side*.025,depth,.021],[side*.115,1.16,.03],[side*.181,1.35,.033]]
      : [[side*.025,depth,.016],[side*.142,1.16,.061],[side*.187,1.216,.064],
         [side*.151,1.24,.034],[side*.178,1.27,.055],[side*.173,1.35,.046]];
    strip(rig.upper,front,lapel,mix(c.top,knit ? c.bottom : porcelain,knit ? .36 : .16),.040);
    strip(rig.upper,front,[[side*.29,.79,.091],[side*.29,.83,.095,side*.012]],mix(c.top,c.bottom,.4),.03);
  }
  if(!knit) strip(rig.upper,front,[[0,1.02,.009],[0,1.07,.045],[0,1.267,.026],[0,1.31,.044],[0,1.35,.025]],c.accent,.038);
  for(const y of (knit ? [.76,.86,.96] : [.83,.94])) {
    rig.upper.add(h.ball(14,8),knit ? 0xb28556 : gold,front(0,y,.043),[.026,.026,.014]);
  }
  if(knit) {
    const book=new h.Sculpt('cloth');
    book.add(new THREE.BoxGeometry(.285,.34,.060),porcelain,[.05,-.01,.095]);
    for(const z of [.06,.13]) book.add(new THREE.BoxGeometry(.30,.36,.015),0x76414a,[.05,-.01,z]);
    book.add(new THREE.BoxGeometry(.023,.36,.083),0x76414a,[-.095,-.01,.095]);
    attachHand(rig,book);
  }
}

function workshopApron(rig,h,c) {
  const front=clothCoat(rig,h,porcelain,.64), back=coatSurface(wrapBody,true);
  trousers(rig,h,c,.219,true);
  h.sleeves(rig,porcelain,mix(porcelain,c.top,.23),.18,.181);
  for(const side of [-1,1]) {
    strip(rig.upper,front,[[side*.17,1.12,.035],[side*.19,1.34,.039]],c.accent,.033);
    strip(rig.upper,back,[[side*.32,.86,.038],[0,1.06,.036],[-side*.18,1.34,.037]],c.accent,.036);
  }
  strip(rig.upper,front,[[0,.64,.41],[0,.85,.40],[0,1.06,.246],[0,1.20,.215]],c.top,.045);
  strip(rig.upper,front,[[0,.744,.139],[0,.770,.172],[0,.91,.174]],mix(c.top,c.bottom,.42),.065);
  for(const x of [-.165,.165]) rig.upper.add(h.ball(12,8),gold,front(x,1.165,.066),[.022,.022,.015]);
}

function coachTracksuit(rig,h,c) {
  const front=clothCoat(rig,h,c.top,.68);
  place(rig.upper,h.lathe([[.533,.674],[.558,.681],[.566,.716],[.558,.727]],40),c.bottom);
  trousers(rig,h,c,.207,false);
  h.sleeves(rig,c.top,c.bottom,.32,.183);
  for(const side of [-1,1]) {
    strip(rig.upper,front,[[side*.445,1.10,.033],[side*.27,1.16,.041],[side*.06,1.235,.037]],porcelain,.030);
  }
  strip(rig.upper,front,[[0,.735,.013],[0,1.12,.014],[0,1.36,.014]],c.bottom,.047);
  rig.upper.add(h.ball(12,8),gold,front(0,1.24,.051),[.018,.035,.014]);
  for(const leg of rig.legs) {
    const x=leg.side*.199;
    place(leg.sculpt,h.tube([[x,-.31,.032],[x*1.03,-.15,.035],[x,.015,.030]],.013),porcelain);
  }
}

function seodangTutor(rig,h,c) {
  dressRole(rig,h,c,'villageTutor');
  const front=coatSurface(wrapBody);
  for (const side of [-1,1]) {
    strip(rig.upper,front,[[side*.32,.91,.045],[side*.28,1.13,.051],[side*.20,1.32,.043]],0x414e5e,.046);
  }
}

function inkMaster(rig,h,c) {
  dressRole(rig,h,c,'courtPainter');
  const front=coatSurface(wrapBody);
  for(const [x,y,dx,dy] of [[-.22,1.14,-.092,.068],[-.22,1.14,.063,.098],[-.27,1.08,-.081,.042]]) {
    stitchedLeaf(rig.upper,front,x,y,dx,dy,.021,0xd5d5a0,.052);
  }
}

function courtAstronomer(rig,h,c) {
  courtHanbok(rig,h,c,'craneDallyeong');
  const globe=new h.Sculpt('metal'), center=[.07,.14,.15];
  for(const turn of [[0,.25,0],[.90,0,-.48],[1.48,.25,0]]) {
    globe.add(h.ring(.173,.014),gold,center,undefined,turn);
  }
  globe.add(h.ball(16,12),0x6da8bd,center,[.073,.073,.073]);
  globe.add(h.lathe([[.108,-.105],[.115,-.084],[.046,-.053],[.032,-.01]],24),0x745538,[.07,0,.15]);
  attachHand(rig,globe);
}

function teaMaster(rig,h,c) {
  courtHanbok(rig,h,c,'jadeDangui');
  const tea=new h.Sculpt('cloth');
  tea.add(h.lathe([[.20,0],[.217,.014],[.222,.031],[.205,.038]],36),0x875538,[.105,-.065,.17],[1,1,.76]);
  tea.add(h.lathe([[.050,0],[.068,.008],[.093,.046],[.100,.104],[.088,.105],[.079,.063]],32),0xe6e6cd,[.105,-.026,.17]);
  tea.add(h.ball(20,10),0xa77945,[.105,.049,.17],[.084,.009,.084]);
  attachHand(rig,tea);
}

function pansoriSinger(rig,h,c) {
  courtHanbok(rig,h,c,'lotusHwarot');
  const fan=new h.Sculpt('silk');
  const point=(a,r)=>[.050+Math.sin(a+.56)*r,-.080+Math.cos(a+.56)*r,.168+.018*Math.cos(a*20)*r/.42];
  place(fan,panel(7,64,(u,v)=>point((u-.5)*2.5,.10+v*.31)),porcelain,'silk');
  place(fan,panel(2,64,(u,v)=>point((u-.5)*2.5,.40+v*.021)),wine,'silk');
  for(let i=0;i<11;i++) {
    const a=(i/10-.5)*2.5;
    place(fan,h.tube([point(a,0),point(a,.18),point(a,.402)],.008,8),0xaf8651);
  }
  attachHand(rig,fan);
}

// Floor-length layered cloth moves with the hips, while its mantle and collar follow the shoulders.
function mentorRobe(rig,h,c,hem,flare) {
  const cloth=(a,t,lift=0)=>{
    const r=.504+(flare+.032*Math.cos(12*a))*(1-t)**1.25+lift;
    return [r*Math.sin(a),blend(hem,.87,t),.94*r*Math.cos(a)];
  };
  place(rig.lower,panel(14,72,(u,v)=>cloth(TAU*u,v)),c.bottom);
  for(const t of [.055,.105]) place(rig.lower,panel(2,72,(u,v)=>cloth(TAU*u,t+.018*v,.006)),c.trim);
  h.socks(rig,porcelain); h.shoes(rig,c);
  const front=clothCoat(rig,h,c.top,.71);
  h.sleeves(rig,c.top,c.trim,.29,.195);
  return front;
}

function shoulderMantle(rig,color,edging,depth) {
  const surface=(u,v,lift=0)=>{
    const a=(u-.5)*TAU, r=.235+.417*Math.sin(v*1.43)+lift;
    const drop=depth*(1-.31*Math.cos(a));
    return [Math.sin(a)*r,1.37-v*drop,.86*Math.cos(a)*r];
  };
  place(rig.upper,panel(10,64,surface),color,'silk');
  place(rig.upper,panel(2,64,(u,v)=>surface(u,.90+v*.095,.008)),edging,'silk');
}

function royalTutor(rig,h,c) {
  const front=mentorRobe(rig,h,{...c,top:0x66394f,bottom:0x51425d,trim:gold},.19,.18);
  shoulderMantle(rig,0x913e50,porcelain,.29);
  for(let i=-2;i<=2;i++) {
    const x=i*.108;
    rig.upper.add(h.ball(12,8),gold,front(x,1.035+.95*x*x,.065),[.028,.028,.015]);
  }
  rig.upper.add(new THREE.OctahedronGeometry(.085),0x6da5a4,front(0,1.085,.09),[.80,1,.45]);
}

function pilgrimSaint(rig,h,c) {
  const front=mentorRobe(rig,h,{...c,top:porcelain,bottom:0xe1ce9e,trim:gold},.14,.20);
  for(const side of [-1,1]) {
    strip(rig.upper,front,[[side*.17,.73,.067],[side*.17,1.13,.070],[side*.13,1.35,.053]],0x925540,.044);
  }
  const lantern=new h.Sculpt('metal'), at=[.063,-.155,.12];
  lantern.add(h.ball(20,16),0xf8cc72,at,[.125,.142,.100]);
  for (const sign of [-1,1]) {
    lantern.add(h.lathe([[.102,0],[.130,.018],[.097,.042]],20),gold,[at[0],at[1]+sign*.115,at[2]]);
    place(lantern,h.tube([[at[0]+sign*.084,-.256,.15],[at[0]+sign*.12,-.15,.16],[at[0]+sign*.085,-.04,.15]],.012),0x986b43);
  }
  lantern.add(h.ring(.064,.013),gold,[.063,.044,.12]);
  attachHand(rig,lantern);
}

function dawnAngel(rig,h,c) {
  const front=mentorRobe(rig,h,{...c,top:0xfff6e5,bottom:0xd1dfea,trim:gold},.13,.27);
  strip(rig.upper,front,[[.26,.78,.060],[.11,.99,.077],[-.08,1.17,.076],[-.20,1.33,.057]],gold,.048);
  for(const side of [-1,1]) {
    rig.upper.add(h.ball(24,16),0xeee9dd,[side*.48,1.12,-.41],[.36,.25,.10],[0,0,side*.35]);
    for(let i=0;i<6;i++) {
      const f=i/5, start=.38+.18*f, reach=.38+.53*f, rise=-.38+.77*f;
      const feather=(u,v)=>{
        const a=u*TAU, spread=.108*Math.sin(Math.PI*v)**.78;
        return [side*(start+reach*v-spread*Math.sin(a)*rise),1.03+.19*f+rise*v+spread*Math.sin(a)*reach,
          -.44-.115*Math.sin(Math.PI*v)+.035*Math.cos(a)*Math.sin(Math.PI*v)-f*.016];
      };
      place(rig.upper,panel(14,16,feather),i%2 ? 0xfffaed : 0xd5e2e9,'silk');
    }
  }
}

function moonMage(rig,h,c) {
  mentorRobe(rig,h,{...c,top:0x676286,bottom:0x393758,trim:0xd4b779},.16,.25);
  shoulderMantle(rig,0x484365,gold,.38);
  const staff=new h.Sculpt('metal');
  place(staff,h.tube([[.04,-.40,.12],[.07,.06,.12],[.12,.30,.14]],.026),0x805b46);
  staff.add(new THREE.TorusGeometry(.127,.036,12,32,Math.PI*1.62),gold,[.12,.39,.14],undefined,[0,0,.55]);
  staff.add(new THREE.OctahedronGeometry(.061),0x9ecad6,[.13,.39,.15]);
  attachHand(rig,staff);
}

function forestSage(rig,h,c) {
  mentorRobe(rig,h,{...c,top:0x819363,bottom:0x4c6655,trim:0xb6ad74},.30,.19);
  shoulderMantle(rig,0x537353,0xa9b583,.32);
  for(let i=0;i<12;i++) {
    const a=TAU*i/12;
    rig.upper.add(h.ball(14,10),i%2 ? 0x7e9a66 : 0x63895c,[.54*Math.sin(a),1.06,.48*Math.cos(a)],
      [.091,.188,.043],[0,a,.20]);
  }
  const sprig=new h.Sculpt('cloth');
  place(sprig,h.tube([[.03,-.20,.12],[.06,.02,.12],[.16,.30,.14],[.24,.43,.14]],.021),0x89653e);
  for(const [x,y,turn] of [[.08,.13,.78],[.20,.24,-.85],[.16,.32,.72]]) {
    sprig.add(h.ball(16,10),0x78a46b,[x,y,.14],[.060,.094,.025],[0,0,turn]);
  }
  blossom(sprig,h,[.24,.43,.14],.084,0xe6b5a5);
  attachHand(rig,sprig);
}

// Plain overlapping robes for the schoolroom. The skirt, sleeves and waist tie
// follow their own joints so the silhouette holds when the teacher bows.
function scholarRobe(rig,h,color,hem,cord) {
  const paper=0xf4eee1;
  h.trousers(rig,mix(color,paper,.53),.28,.193);
  const cloth=(angle,t,lift=0)=>{
    const fullness=(1-t)**1.15;
    const radius=.503+fullness*(.146+.026*Math.cos(angle*9+.4*t))+lift;
    return [Math.sin(angle)*radius,blend(hem,.91,t),Math.cos(angle)*radius*.97];
  };
  place(rig.lower,panel(15,72,(u,v)=>cloth(u*TAU,v)),color);
  // The free edge of the overlapping front continues below the knot.
  place(rig.lower,panel(16,24,(u,v)=>cloth(blend(-.82,.40+.29*v,u),v,.011)),mix(color,paper,.075));
  place(rig.lower,panel(16,3,(u,v)=>cloth(.40+.29*v-.024*u,v,.016)),mix(color,0x645d50,.17));
  const front=clothCoat(rig,h,color,.77);
  roleSleeves(rig,h,{top:color,trim:paper},'scholar',{sleeve:.223});
  strip(rig.upper,front,[[0,1.13,.038],[.10,1.26,.046],[.17,1.36,.043]],paper,.032);
  strip(rig.upper,front,[[.32,.88,.032],[.14,1.06,.055],[-.055,1.24,.061],[-.18,1.362,.048]],mix(color,0x736c5e,.22),.028);
  strip(rig.upper,front,[[.32,.895,.020],[.14,1.076,.040],[-.055,1.249,.044],[-.18,1.365,.034]],paper,.042);
  place(rig.upper,h.lathe([[.555,.858],[.567,.865],[.565,.90],[.553,.906]],48),cord);
  for(const side of [-1,1]) {
    strip(rig.upper,front,[[.24+side*.078,.726,.014],[.24+side*.03,.82,.018],[.24,.886,.021]],cord,.043);
  }
  rig.upper.add(h.ball(12,8),cord,front(.24,.884,.059),[.038,.028,.020]);
  h.socks(rig,paper); h.shoes(rig,{shoes:0x403c36,sole:0x292826});
}

function elderBeard(rig,h) {
  // Root the beard in the actual jaw profile, leaving the mouth free to move.
  const lock=(u,v)=>{
    const side=2*u-1, a=side*1.04;
    const root=facePoint(rig.faceShape,a,-.67+.18*side*side,1.018);
    const ripple=Math.cos(side*21+v*.8);
    return [root[0]*(1-.74*v**1.65),root[1]-(.51+.022*ripple-.07*side*side)*v,
      root[2]+.031+.055*Math.sin(Math.PI*v)-.17*v*v+.010*ripple*Math.sin(Math.PI*v)];
  };
  place(rig.skull,panel(22,48,lock,(u,v)=>-.055*(1+Math.cos(48*u+v))),0xe8e2d7,'hair');
  for(const side of [-1,1]) {
    const lip=(u,v)=>{
      const [x,y,z]=facePoint(rig.faceShape,side*(.012+.42*u),-.425-.115*u*u,1.035);
      return [x,y+(v-.52)*.085*(.18+.82*Math.sin(Math.PI*u)**.67),z+.018+.014*Math.sin(Math.PI*v)];
    };
    place(rig.skull,panel(6,22,lip),0xe9e3d7,'hair');
  }
  rig.browColor=0xa79d8f;
}

function openPrimer(rig,h) {
  const book=new h.Sculpt('cloth'), cover=0x687775, paper=0xf0e2c7;
  for(const side of [-1,1]) {
    const leaf=(u,v,z)=>[.05+side*u*.19,-.03+(v-.5)*.27,.12+z+.05*u+.012*Math.sin(Math.PI*u)];
    place(book,panel(5,10,(u,v)=>leaf(u,v,0)),cover);
    place(book,panel(6,12,(u,v)=>leaf(.96*u,.035+.93*v,.012)),paper);
    for(const x of [.27,.49,.71]) {
      place(book,h.tube([leaf(x,.26,.016),leaf(x,.70,.016)],.004,6),0x81776b);
    }
  }
  attachHand(rig,book);
}

function greySchoolmaster(rig,h) {
  scholarRobe(rig,h,0xa9a498,.21,0x686157);
  elderBeard(rig,h);
  openPrimer(rig,h);
}

function blueScholar(rig,h) {
  scholarRobe(rig,h,0x94b3c1,.25,0x40494c);
  const book=new h.Sculpt('cloth');
  book.add(new THREE.BoxGeometry(.27,.33,.055),0xe1d4bf,[.063,-.055,.12]);
  for(const z of [.085,.154]) book.add(new THREE.BoxGeometry(.281,.338,.014),0x4d6477,[.063,-.055,z]);
  for(const y of [-.16,-.094,-.028,.038]) book.add(new THREE.BoxGeometry(.043,.010,.019),0xd9c9a4,[-.053,y,.165]);
  book.add(new THREE.BoxGeometry(.044,.119,.008),0xeadfc9,[.135,.008,.166]);
  attachHand(rig,book);
}

function brushTutor(rig,h) {
  scholarRobe(rig,h,0xe1d3b9,.20,0x877664);
  const brush=new h.Sculpt('cloth'), at=[.06,-.023,.12], tilt=[0,0,.31];
  brush.add(h.lathe([[.010,-.16],[.021,-.14],[.020,.27],[.014,.31]],20),0x99683e,at,undefined,tilt);
  brush.add(h.lathe([[.020,-.15],[.025,-.16],[.025,-.22],[.018,-.244],[0,-.297]],20),0x38342e,at,undefined,tilt);
  brush.add(h.lathe([[.024,-.172],[.026,-.167],[.025,-.147]],20),0xbbaa81,at,undefined,tilt);
  attachHand(rig,brush);
}

function practicumTeacher(rig, h, c) {
  const front = clothCoat(rig, h, c.top, .70);
  h.sleeves(rig, porcelain, 0xd7c9ad, .30, .169);
  trousers(rig, h, c, .205, true);
  for (const side of [-1, 1]) {
    strip(rig.upper, front, [[side*.17,1.35,.059],[side*.12,1.25,.062],[0,1.12,.018]], porcelain, .028);
  }
  // A rigid textbook sits against the chest, so its binding follows a bow as well as a stride.
  const book = new h.Sculpt('cloth'), teal = 0x315e58, paper = 0xf5e4bd;
  book.add(new THREE.BoxGeometry(.55,.50,.072), paper);
  for (const z of [-.044,.044]) book.add(new THREE.BoxGeometry(.58,.535,.017), teal, [0,0,z]);
  book.add(new THREE.BoxGeometry(.038,.535,.105), 0x21443f, [-.276,0,0]);
  book.add(new THREE.BoxGeometry(.205,.055,.008), paper, [.028,.105,.056]);
  book.add(new THREE.BoxGeometry(.13,.011,.008), 0xdab172, [.028,.049,.056]);
  book.add(new THREE.BoxGeometry(.042,.070,.012), 0xba6658, [.144,-.269,0]);
  const textbook = book.build();
  textbook.name = 'Practicum textbook';
  textbook.position.set(0,1.047,.511);
  textbook.rotation.set(-.44,0,-.055);
  rig.chest.add(textbook);
}

function poisedBookworm(rig, h, c) {
  const front = clothCoat(rig, h, 0x724052, .68);
  h.sleeves(rig, 0xf2e5d8, 0x744557, .29, .165);
  place(rig.lower, h.pleated([[.64,.26],[.66,.285],[.64,.42],[.52,.76],[.49,.82]], 14,.037,[.26,.82]), c.bottom);
  h.socks(rig, 0x494053, .25);
  streetShoes(rig,h,c,true);
  for (const side of [-1, 1]) {
    strip(rig.upper, front, [[side*.14,1.35,.052],[side*.095,1.25,.071],[0,1.15,.024]], porcelain, .028);
    strip(rig.upper, front, [[0,1.265,.018],[side*.107,1.28,.043],[side*.132,1.30,.029]], 0x343047, .051);
    strip(rig.upper, front, [[0,1.26,.022],[side*.041,1.18,.027],[side*.061,1.13,.025]], 0x47405a, .056);
  }
  for (const y of [.80,.935,1.07]) rig.upper.add(h.ball(14,10),gold,front(0,y,.026),[.023,.023,.014],undefined,'metal');
  rig.upper.add(h.ball(14,10),gold,front(0,1.269,.066),[.033,.029,.016],undefined,'metal');
}

function thoughtfulLecturer(rig, h, c) {
  const front = clothCoat(rig, h, c.top, .60), camel = 0xc8a880;
  trousers(rig, h, c, .19, true);
  h.sleeves(rig, c.top, c.top, .32, .172);
  strip(rig.upper, front, [[0,.94,.012],[0,1.12,.092],[0,1.33,.15],[0,1.38,.115]], camel, .026);
  place(rig.upper, h.lathe([[.183,1.342],[.204,1.363],[.189,1.431],[.167,1.449]],32), camel);
  for (const side of [-1,1]) {
    strip(rig.upper,front,[[side*.022,.93,.03],[side*.148,1.15,.064],[side*.21,1.238,.049],
      [side*.15,1.255,.029],[side*.175,1.33,.048]],0x495571,.048);
  }
  // A fountain pen peeks above the welt of the breast pocket.
  const pocketX = -.254;
  place(rig.upper,h.tube([front(pocketX,1.085,.056),front(pocketX-.012,1.178,.058)],.014,8), gold,'metal');
  strip(rig.upper,front,[[pocketX,1.078,.093],[pocketX,1.105,.093]],0x55617b,.072);
  for (const y of [.754,.897]) rig.upper.add(h.ball(14,10),0x665044,front(.015,y,.035),[.025,.025,.016]);
}

const teacherConcepts = {
  teacherPracticum: practicumTeacher, teacherBookworm: poisedBookworm, teacherIntellectual: thoughtfulLecturer,
  teacherGreyMaster:greySchoolmaster, teacherBlueScholar:blueScholar, teacherBrushTutor:brushTutor,
  teacherSeodang:seodangTutor, teacherInk:inkMaster, teacherStars:courtAstronomer,
  teacherTea:teaMaster, teacherPansori:pansoriSinger, teacherNoble:royalTutor,
  teacherSaint:pilgrimSaint, teacherAngel:dawnAngel, teacherMoon:moonMage, teacherGrove:forestSage,
};

export function dressFinal(rig, look, colors, helpers) {
  if(Object.hasOwn(teacherConcepts,look.outfit)) {
    teacherConcepts[look.outfit](rig,helpers,colors);
    return true;
  }
  if (Object.hasOwn(koreanWardrobe,look.outfit)) {
    koreanWardrobe[look.outfit](rig,helpers,colors);
    return true;
  }
  if (Object.hasOwn(roleHanbok,look.outfit)) {
    dressRole(rig,helpers,colors,look.outfit);
    return true;
  }
  if (courtOutfits.includes(look.outfit)) {
    courtHanbok(rig,helpers,colors,look.outfit);
    return true;
  }
  switch (look.outfit) {
    case 'teacherBlazer': lectureJacket(rig,helpers,colors,false); return true;
    case 'teacherCardigan': lectureJacket(rig,helpers,colors,true); return true;
    case 'teacherApron': workshopApron(rig,helpers,colors); return true;
    case 'teacherTrack': coachTracksuit(rig,helpers,colors); return true;
    case 'hanbokSkirt': hanbok(rig, helpers, colors, false); return true;
    case 'modernHanbok': hanbok(rig, helpers, colors, true); return true;
    case 'varsity': blouson(rig, helpers, colors, false); return true;
    case 'leather': blouson(rig, helpers, colors, true); return true;
    case 'dress': snowflowerDress(rig, helpers, colors); return true;
    default: return dressGpt(rig, look, colors, helpers);
  }
}
