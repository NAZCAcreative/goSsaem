/* eslint-disable */
// Generated from public/dev/avatar-best/wardrobe-base.js by scripts/sync-character3d.cjs. Edit that file, then run the script.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const cream = 0xfff1d8;
const brass = 0xd7a963;
const steel = 0xc7cdd0;
const mix = (color, tone, amount) => new THREE.Color(color).lerp(new THREE.Color(tone), amount).getHex();

// Flat panels follow the body's surface. UVs and normals match the attributes in Sculpt.
function surface(rows, columns, point) {
  const positions = [], uv = [], index = [];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const u = column / columns, v = row / rows;
      positions.push(...point(u, v));
      uv.push(u, v);
      if (row < rows && column < columns) {
        const a = row * (columns + 1) + column, b = a + columns + 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

// A sequence of left and right edges gives each silk tie a folded, tapered end.
function ribbon(sculpt, rows, color, finish = 'cloth') {
  const shape = surface(rows.length - 1, 2, (u, v) => {
    const [left, right] = rows[Math.round(v * (rows.length - 1))];
    return left.map((x, i) => x + (right[i] - x) * u + (i === 2 && u === .5 ? .009 : 0));
  });
  sculpt.add(shape, color, undefined, undefined, undefined, finish);
}

function flower(sculpt, h, at, size, petal, center) {
  const [x, y, z] = at;
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5;
    sculpt.add(h.ball(10, 6), petal, [x + Math.sin(a) * size * .52, y + Math.cos(a) * size * .52, z],
      [size * .37, size * .51, size * .15], [0, 0, -a]);
  }
  sculpt.add(h.ball(10, 6), center, [x, y, z + size * .11], [size * .25, size * .25, size * .14], undefined, 'metal');
}

// Order the stitches on the same folded surface as the cloth. This keeps the
// embroidery on the skirt as it widens, including the shorter everyday cut.
function embroideredSprig(sculpt, h, cloth, a, t, size, stem, petals) {
  const at = (x, y, loft = .008) => cloth(t + y * size, a + x * size, loft);
  for (const points of [
    [[-.32, -.035], [-.19, -.01], [-.04, .055], [.08, .105], [.22, .121]],
    [[-.13, .01], [-.16, .085], [-.235, .122]],
  ]) {
    sculpt.add(h.tube(points.map(([x, y]) => at(x, y)), .008 * size, 12), stem);
  }
  for (const [x, y, r] of [[-.227, .131, .056], [.219, .125, .068], [.046, .12, .039]]) {
    for (let i = 0; i < 5; i++) {
      const p = i * TAU / 5;
      sculpt.add(surface(3, 8, (u, v) => {
        const angle = u * TAU, vx = v * Math.cos(angle), vy = v * Math.sin(angle);
        const dx = r * (.48 + .58 * vy), dy = r * .37 * vx;
        return at(x + Math.sin(p) * dx + Math.cos(p) * dy, y + Math.cos(p) * dx - Math.sin(p) * dy, .011 + .003 * (1 - v));
      }), petals);
    }
    sculpt.add(h.ball(8, 6), stem, at(x, y, .016), [.014 * size, .012 * size, .012 * size]);
  }
}

function chima(rig, h, c, short) {
  const hem = short ? .43 : .225, top = .91, flare = short ? .255 : .392;
  function textile(t, a, offset = 0) {
    const phase = 10 * a + t * .42, drape = Math.pow(1 - t, .76);
    const fold = .047 * Math.cos(phase) + .010 * Math.cos(2 * phase);
    const r = .474 + flare * drape + .032 * Math.sin(t * Math.PI) + drape * fold + offset;
    return [Math.sin(a) * r, hem + t * (top - hem), Math.cos(a) * r];
  }
  function section(t0, t1, color) {
    const columns = 120, rows = Math.max(2, Math.ceil((t1 - t0) * 14));
    const cloth = surface(rows, columns, (u, v) => textile(t0 + (t1 - t0) * v, u * TAU));
    const pigment = new Float32Array((rows + 1) * (columns + 1));
    for (let row = 0; row <= rows; row++) {
      const t = t0 + (t1 - t0) * row / rows;
      for (let col = 0; col <= columns; col++) {
        const valley = .5 - .5 * Math.cos(10 * col / columns * TAU + t * .42);
        pigment[row * (columns + 1) + col] = -.20 * valley * (1 - .4 * t) + .025 * (1 - valley);
      }
    }
    cloth.setAttribute('shade', new THREE.BufferAttribute(pigment, 1));
    rig.lower.add(cloth, color);
  }
  const binding = mix(c.bottom, 0x241c31, .4), silk = mix(c.bottom, c.trim, .30);
  section(0, .04, binding);
  section(.04, .056, silk);
  section(.056, .13, mix(c.bottom, c.accent, .22));
  section(.13, .144, silk);
  section(.144, 1, c.bottom);
  // A turned-under hem closes the opening when the figure bows.
  rig.lower.add(surface(2, 96, (u, v) => {
    const [x, y, z] = textile(0, u * TAU);
    const r = .54 + .46 * v;
    return [x * r, y + .018 * (1 - v), z * r];
  }), mix(c.bottom, 0x25252c, .4));

  if (short) {
    const startAngle = t => -.65 + .82 * t;
    const wrap = (u, t, lift) => textile(t, startAngle(t) + u * 1.33, lift);
    rig.lower.add(surface(10, 30, (u, v) => wrap(u, .03 + .97 * v, .011)), mix(c.bottom, c.trim, .18));
    rig.lower.add(surface(12, 2, (u, v) => wrap(u * .026, .03 + .97 * v, .016)), c.trim);
  }
  const thread = mix(c.bottom, brass, .53), petal = mix(c.trim, c.bottom, .23);
  embroideredSprig(rig.lower, h, textile, short ? -.98 : .60, .22, short ? .78 : 1.14, thread, petal);
  embroideredSprig(rig.lower, h, textile, Math.PI + .30, .22, .80, thread, petal);
  return textile;
}

// The norigae is built in final hip coordinates so its knot and tassel follow
// the skirt through the waist shaping and the longer idol proportions.
function hangNorigae(rig, look, h, c, textile, short) {
  rig.attachOrnament = hips => {
    const jewel = new h.Sculpt('cloth');
    const cinched = look.waist ?? look.gender === 'f';
    function onSkirt(t) {
      const [x, y, z] = textile(t, -.44, .045);
      const taper = cinched ? 1 - .27 * Math.exp(-(((y - .92) / .16) ** 2)) + .09 * Math.exp(-(((y - .56) / .15) ** 2)) : 1;
      return new THREE.Vector3(x * taper, y, z * taper);
    }
    const pivot = onSkirt(.96);
    const spot = (t, dx = 0, dy = 0, dz = 0) => onSkirt(t).sub(pivot).add(new THREE.Vector3(dx, dy, dz)).toArray();
    const silk = mix(short ? c.bottom : c.accent, 0xb54740, short ? .32 : .70);
    const jade = mix(0x54a795, c.accent, .20), cord = mix(silk, brass, .32);
    const knot = short ? .70 : .67, bead = short ? .59 : .55, head = short ? .47 : .45, end = short ? .26 : .19;

    jewel.add(h.tube([spot(.98), spot(.84, -.014), spot(knot)], .012, 8), cord);
    for (const side of [-1, 1]) {
      jewel.add(h.tube([spot(knot, 0, .012), spot(knot, side * .032, .035), spot(knot, side * .048, .006),
        spot(knot, side * .024, -.018), spot(knot, 0, .006, .004)], .010, 12), cord);
    }
    jewel.add(h.ball(16, 12), jade, spot(bead, 0, 0, .007), [.040, short ? .038 : .047, .022], undefined, 'enamel');
    jewel.add(h.ball(10, 6), brass, spot(head, 0, .012, .007), [.035, .014, .019], undefined, 'metal');
    for (let i = 0; i < 5; i++) {
      const s = (i - 2) / 2;
      const silkEnd = end + .03 * s * s;
      jewel.add(h.tube([spot(head, .015 * s, 0, .008), spot((head + end) / 2, .022 * s, 0, .015),
        spot(silkEnd, s * (short ? .032 : .040), 0, .018)], .010, 8), i % 2 ? mix(silk, brass, .14) : silk);
    }
    const pendant = jewel.build();
    pendant.position.copy(pivot);
    hips.add(pendant);
    rig.poseOrnament = (motion, time) => {
      const speed = motion === 'run' ? 14 : motion === 'walk' ? 9.5 : motion === 'dance' ? 7 : 2.2;
      const swing = motion === 'run' || motion === 'dance' ? .19 : motion === 'walk' ? .12 : .023;
      pendant.rotation.z = Math.sin(time * speed - .52) * swing;
      pendant.rotation.x = -.38 * swing * (1 + Math.cos(time * speed - .52));
    };
  };
}

function wrapJacket(rig, h, c, modern) {
  h.torso(rig, c.top, modern ? .85 : .80, 1.045);
  for (const arm of rig.arms) {
    const narrow = mix(c.accent, brass, .56);
    arm.sculpt.add(h.lathe([[.153, -.429], [.193, -.428], [.202, -.41], [.204, -.389]], 28), mix(c.accent, c.bottom, .14));
    arm.sculpt.add(h.lathe([[.204, -.389], [.204, -.372]], 28), narrow);
    arm.sculpt.add(h.lathe([[.204, -.372], [.203, -.354]], 28), c.trim);
    arm.sculpt.add(h.lathe([[.203, -.354], [.202, -.32], [.196, -.27], [.188, -.22], [.181, -.18],
      [.179, -.14], [.175, -.06], [.168, .017], [.138, .088], [.089, .126], [0, .146]], 28), c.top);
  }
  const inner = mix(c.trim, 0xfff8ea, .52);
  const collar = (rows, top) => {
    ribbon(rig.upper, rows, mix(c.accent, c.top, top ? .39 : .58));
    const trim = rows.map(([left, right]) => [.58, 1].map(u =>
      left.map((v, i) => v + u * (right[i] - v) + (i === 2 ? .013 : 0))));
    ribbon(rig.upper, trim, inner);
  };
  collar([
    [[.145, 1.39, .18], [.275, 1.35, .16]], [[.052, 1.29, .398], [.170, 1.25, .399]],
    [[-.045, 1.161, .489], [.062, 1.135, .50]],
  ], false);
  collar([
    [[-.28, 1.35, .17], [-.15, 1.395, .17]], [[-.223, 1.26, .381], [-.105, 1.316, .363]],
    [[-.13, 1.135, .489], [-.024, 1.198, .477]], [[.016, 1.023, .552], [.126, 1.080, .536]],
    [[.10, .982, .55], [.19, 1.035, .536]],
  ], true);
  rig.upper.add(h.tube([[-.22, 1.26, .383], [-.13, 1.135, .491], [.016, 1.023, .554], [.105, .982, .552]], .012, 10),
    mix(c.top, c.bottom, .33));

  const tie = mix(c.accent, c.bottom, .18), knot = [.135, 1.014, .585];
  // Turn the silk back into a real open loop. Its contrasting interior remains visible from the side.
  ribbon(rig.upper, [
    [[.132, .996, .582], [.167, 1.037, .587]], [[.230, 1.018, .542], [.228, 1.083, .542]],
    [[.343, 1.036, .533], [.320, 1.115, .532]],
  ], mix(tie, 0x302b36, .42));
  ribbon(rig.upper, [
    [[.122, .986, .585], [.167, 1.042, .60]], [[.251, .988, .613], [.231, 1.10, .610]],
    [[.343, 1.036, .537], [.320, 1.115, .536]],
  ], tie);
  ribbon(rig.upper, [
    [[.102, .994, .593], [.161, 1.019, .597]], [[.036, .887, .616], [.132, .891, .617]],
    [[-.050, .764, .642], [.065, .755, .65]], [[-.098, modern ? .716 : .608, modern ? .667 : .708], [.012, modern ? .684 : .574, modern ? .673 : .741]],
  ], tie);
  ribbon(rig.upper, [
    [[.138, .988, .585], [.183, 1.012, .577]], [[.185, .894, .615], [.260, .923, .602]],
    [[.251, .737, .631], [.327, .766, .592]],
  ], mix(tie, c.bottom, .22));
  rig.upper.add(h.ball(14, 9), tie, knot, [.069, .054, .04], [0, 0, .4]);
  flower(rig.upper, h, [.133, 1.016, .626], .042, inner, brass);
}

function courtShoes(rig, h, c) {
  const sole = mix(c.sole, cream, .36), binding = mix(c.shoes, c.accent, .30);
  for (const leg of rig.legs) {
    const s = leg.side;
    leg.sculpt.add(h.ball(22, 14), c.shoes, [0, -.395, .105], [.235, .151, .349], undefined, 'leather');
    leg.sculpt.add(h.ball(20, 10), sole, [0, -.478, .111], [.24, .053, .354]);
    leg.sculpt.add(h.ball(16, 8), binding, [s * .182, -.409, .125], [.057, .067, .190], [0, s * -.10, s * .05], 'leather');
    leg.sculpt.add(h.ball(14, 8), c.shoes, [0, -.304, .186], [.119, .066, .136], [-.25, 0, 0], 'leather');
    for (let i = 0; i < 2; i++) {
      const y = -.255 - i * .026, z = .179 + i * .061;
      leg.sculpt.add(h.tube([[-.078, y - .014, z], [0, y + .008, z + .012], [.078, y - .014, z]], .010, 6), mix(sole, cream, .54));
    }
    leg.sculpt.add(h.ball(12, 8), binding, [0, -.36, -.179], [.11, .074, .042], undefined, 'leather');
  }
}

// A low-cut shoe with a continuous heel, toe box and throat. The upper narrows
// around the ankle, so the stocking shows through the opening even at full stride.
export function schoolShoes(rig, h, c, stocking, maryJane) {
  const profile = [
    [.191,.291,.082,-.509], [.210,.308,.084,-.502], [.213,.311,.084,-.466],
    [.209,.305,.085,-.456], [.211,.315,.086,-.421], [.205,.298,.080,-.374],
    [.193,.268,.058,-.333], [.178,.203,.033,-.311], [.166,.154,.001,-.297],
  ];
  const at = (row, a) => {
    const [width,length,center,height] = profile[row];
    const toe = Math.cos(a);
    return [width*Math.sin(a)*(1+.05*toe), height, center + length*toe];
  };
  const section = (first,last) => surface(last-first,48,(u,v)=>at(first+Math.round(v*(last-first)),u*TAU));
  const sole = section(0,2), welt = section(2,3), upper = section(3,8);
  const strap = surface(6,20,(u,v)=>{
    const a = (u-.5)*Math.PI;
    return [.160*Math.sin(a), -.326+.055*Math.cos(a), .096+.065*Math.cos(a)+(v-.5)*.062];
  });
  for (const leg of rig.legs) {
    // The stocking follows the foot into the shoe. The curved instep fills the
    // throat beneath the strap, including when the foot points at the camera.
    leg.sculpt.add(h.lathe([[.150,-.385],[.166,-.350],[.172,-.27],[.173,-.211],[.173,-.182],
      [.174,-.157],[.171,-.145],[.163,-.144]],32),stocking);
    leg.sculpt.add(h.ball(24,14),stocking,[0,-.410,.075],[.184,.121,.275]);
    leg.sculpt.add(sole,c.sole).add(welt,mix(c.shoes,c.trim,.22))
      .add(upper,c.shoes,undefined,undefined,undefined,'leather');
    leg.sculpt.add(h.ball(20,8),c.sole,[0,-.505,.081],[.193,.014,.295]);
    leg.sculpt.add(strap,mix(c.shoes,c.sole,.18),undefined,undefined,undefined,'leather');
    if (maryJane) {
      leg.sculpt.add(h.ball(10,8),brass,[leg.side*.154,-.308,.118],[.019,.018,.018],undefined,'metal');
    } else {
      leg.sculpt.add(h.tube([[-.066,-.288,.163],[0,-.274,.166],[.066,-.288,.163]],.009,8),brass,undefined,undefined,undefined,'metal');
    }
  }
}

function wrappedOutfit(rig, look, h, c, modern) {
  const textile = chima(rig, h, c, modern);
  wrapJacket(rig, h, c, modern);
  hangNorigae(rig, look, h, c, textile, modern);
  h.socks(rig, mix(c.trim, cream, .38), modern ? .24 : .16);
  if (modern) {
    courtShoes(rig, h, c);
  } else {
    h.shoes(rig, c);
    for (const leg of rig.legs) {
      leg.sculpt.add(h.ball(14, 8), c.accent, [0, -.374, .321], [.132, .062, .085]);
      leg.sculpt.add(h.ball(12, 6), mix(c.shoes, brass, .6), [0, -.332, .34], [.047, .019, .028], undefined, 'metal');
    }
  }
}

// Closed trouser legs replace the skin inside them. Rings on both sides of the knee
// keep the trouser silhouette continuous when the tall rig lengthens and bends it.
function tailoredTrousers(rig, h, color, width) {
  rig.lower.add(h.lathe([[0, .385], [.32, .392], [.45, .48], [.498, .62], [.493, .76]], 32), color);
  for (const leg of rig.legs) {
    const skin = leg.sculpt.parts.get('skin');
    if (skin) {
      for (const piece of skin) piece.dispose();
      leg.sculpt.parts.delete('skin');
    }
    const profile = [[0, -.389], [.77, -.389], [.83, -.37], [.84, -.32], [.86, -.28], [.90, -.245],
      [.95, -.215], [1.00, -.19], [1.01, -.165], [1.00, -.14], [1.01, -.105], [1.03, -.055], [1.02, .02], [.85, .10], [0, .125]];
    leg.sculpt.add(h.lathe(profile.map(([r, y]) => [r * width, y]), 24), color);
  }
}

const varsityBody = [[.585, .82], [.591, .853], [.579, .97], [.551, 1.04],
  [.484, 1.17], [.414, 1.25], [.29, 1.345], [.20, 1.395], [0, 1.40]];

function varsityCrane(sculpt, c) {
  function onCoat(x, y, lift) {
    const i = Math.max(1, varsityBody.findIndex(([, height]) => height >= y));
    const [r0, y0] = varsityBody[i - 1], [r1, y1] = varsityBody[i];
    const r = THREE.MathUtils.lerp(r0, r1, (y - y0) / (y1 - y0));
    return [x, y, -Math.sqrt(Math.max(.001, r * r - x * x)) - lift];
  }
  // Each felt shape is triangulated and subdivided before being laid over the
  // jacket, so the broad wings curve around the back rather than cutting through it.
  function applique(outline, color, lift) {
    const polygon = outline.map(([x, y]) => new THREE.Vector2(x, y));
    const triangles = THREE.ShapeUtils.triangulateShape(polygon, []);
    for (const [a, b, c] of triangles) {
      const shape = surface(4, 4, (s, t) => {
        const p = polygon[a].clone().lerp(polygon[b], s).lerp(polygon[c], t);
        return onCoat(p.x, p.y, lift);
      });
      sculpt.add(shape, color);
    }
  }
  const ivory = mix(c.trim, cream, .72), feather = mix(ivory, c.top, .32);
  applique([[-.018, .986], [.010, 1.068], [.086, 1.126], [.243, 1.246], [.304, 1.281],
    [.263, 1.190], [.226, 1.177], [.242, 1.186], [.206, 1.122], [.162, 1.113], [.120, 1.053], [.062, 1.014]], feather, .019);
  applique([[-.277, .907], [-.177, .97], [-.099, 1.048], [-.080, 1.083], [-.181, 1.116],
    [-.370, 1.25], [-.299, 1.22], [-.328, 1.261], [-.224, 1.223], [-.267, 1.267],
    [-.121, 1.197], [-.041, 1.132], [.025, 1.038], [.082, 1.033], [.147, 1.086],
    [.184, 1.094], [.213, 1.074], [.188, 1.060], [.167, 1.062], [.094, .989],
    [.012, .966], [-.093, .962], [-.238, .879], [-.183, .930]], ivory, .027);
  applique([[.185, 1.088], [.209, 1.079], [.255, 1.056], [.205, 1.068]], brass, .034);
  applique([[-.219, 1.207], [-.104, 1.151], [-.021, 1.049], [-.127, 1.14]], feather, .035);
}

function varsity(rig, h, c) {
  const stripe = mix(c.trim, cream, .4), knit = mix(c.top, c.bottom, .46);
  // Common boundary rings make the ribbing part of the garment surface.
  rig.upper.add(h.lathe([[.546, .698], [.564, .708], [.574, .740]], 36), knit);
  rig.upper.add(h.lathe([[.574, .740], [.578, .761]], 36), stripe);
  rig.upper.add(h.lathe([[.578, .761], [.583, .793], [.585, .82]], 36), knit);
  rig.upper.add(h.lathe(varsityBody, 36), c.top);
  for (const arm of rig.arms) {
    arm.sculpt.add(h.lathe([[.145, -.46], [.162, -.454], [.172, -.427]], 28), knit);
    arm.sculpt.add(h.lathe([[.172, -.427], [.178, -.398]], 28), stripe);
    arm.sculpt.add(h.lathe([[.178, -.398], [.182, -.365], [.188, -.348]], 28), knit);
    arm.sculpt.add(h.lathe([[.188, -.348], [.200, -.322], [.204, -.286], [.206, -.246], [.205, -.207],
      [.203, -.172], [.2, -.136], [.195, -.08], [.184, .025], [.157, .090], [.104, .137], [0, .16]], 28), stripe);
  }
  rig.upper.add(h.ring(.236, .05), knit, [0, 1.376, .01], undefined, h.flat);
  ribbon(rig.upper, [
    [[-.033, 1.33, .32], [.033, 1.33, .32]], [[-.034, 1.17, .499], [.034, 1.17, .499]],
    [[-.035, .994, .571], [.035, .994, .571]], [[-.036, .759, .589], [.036, .759, .589]],
  ], knit);
  for (const [y, z] of [[1.15, .509], [1.00, .578], [.85, .594]]) {
    rig.upper.add(h.ball(10, 6), brass, [0, y, z], [.025, .025, .016], undefined, 'metal');
  }
  for (const s of [-1, 1]) {
    const welt = [[s * .28, .89, .528], [s * .342, .942, .484], [s * .383, .976, .446]];
    rig.upper.add(h.tube(welt, .023, 7), knit);
    rig.upper.add(h.tube(welt.map(([x,y,z]) => [x, y + .012, z + .01]), .009, 7), stripe);
  }
  // A chenille G, proud of its contrasting felt patch.
  const patch = [-.254, 1.084, .48], patchAngle = [-.16, -.46, 0];
  rig.upper.add(h.ball(16, 10), mix(c.accent, brass, .46), patch, [.134, .14, .034], patchAngle);
  rig.upper.add(h.ball(16, 10), stripe, [patch[0] - .006, patch[1], patch[2] + .008], [.118, .124, .036], patchAngle);
  const letter = [[.048, .049], [.012, .068], [-.046, .054], [-.063, -.004], [-.044, -.055],
    [.012, -.067], [.052, -.044], [.052, -.003], [.01, -.003]].map(([x, y]) => [x, y, .048]);
  rig.upper.add(h.tube(letter, .015, 19), mix(c.accent, c.bottom, .46), patch, undefined, patchAngle);
  varsityCrane(rig.upper, c);
  tailoredTrousers(rig, h, c.bottom, .215);
  courtShoes(rig, h, c);
}

function motoJacket(rig, h, c) {
  const lapel = mix(c.top, c.trim, .21);
  rig.upper.add(h.lathe([[.548, .755], [.56, .764], [.568, .823]], 32),
    mix(c.top, 0x15171c, .48), undefined, undefined, undefined, 'leather');
  rig.upper.add(h.lathe([[.568, .823], [.568, .86], [.551, .97], [.509, 1.095], [.473, 1.178],
    [.387, 1.246], [.308, 1.333], [.20, 1.393], [0, 1.4]], 32), c.top, undefined, undefined, undefined, 'leather');
  for (const arm of rig.arms) {
    arm.sculpt.add(h.lathe([[.14, -.45], [.157, -.443], [.169, -.421], [.178, -.38]], 24),
      lapel, undefined, undefined, undefined, 'leather');
    arm.sculpt.add(h.lathe([[.178, -.38], [.182, -.35], [.185, -.30], [.185, -.25], [.184, -.21],
      [.183, -.172], [.18, -.13], [.174, -.052], [.173, .03], [.142, .096], [.086, .132], [0, .15]], 24),
      c.top, undefined, undefined, undefined, 'leather');
  }
  for (const s of [-1, 1]) {
    ribbon(rig.upper, [
      [[s * .14, 1.363, .26], [s * .29, 1.319, .256]],
      [[s * .07, 1.25, .432], [s * .285, 1.215, .365]],
      [[s * .12, 1.17, .464], [s * .228, 1.202, .417]],
      [[s * .02, 1.058, .538], [s * .045, 1.075, .537]],
    ], lapel, 'leather');
    rig.upper.add(h.ball(9, 6), steel, [s * .20, 1.23, .423], [.024, .022, .013], undefined, 'metal');
  }
  rig.upper.add(h.tube([[-.23, 1.233, .428], [-.113, 1.106, .529], [.05, .947, .574], [.16, .81, .569]], .018, 16),
    steel, undefined, undefined, undefined, 'metal');
  rig.upper.add(h.ring(.029, .009), steel, [-.176, 1.135, .507], [.75, 1.25, .8], [0, -.2, -.25], 'metal');
  const pocket = [[-.340, .875, .462], [-.255, .924, .516], [-.147, .975, .553]];
  rig.upper.add(h.tube(pocket, .019, 9), lapel, undefined, undefined, undefined, 'leather');
  rig.upper.add(h.tube(pocket.map(([x,y,z]) => [x, y + .004, z + .012]), .007, 9), steel, undefined, undefined, undefined, 'metal');
  for (const s of [-1, 1]) {
    // A topstitched shoulder yoke joins the two back panels.
    const seam = [[s * .39, 1.165, -.273], [s * .297, 1.158, -.389], [s * .171, 1.117, -.48], [0, 1.09, -.522]];
    rig.upper.add(h.tube(seam, .012, 12), mix(lapel, c.top, .58), undefined, undefined, undefined, 'leather');
  }
  tailoredTrousers(rig, h, c.bottom, .203);
  courtShoes(rig, h, c);
}

function campusCardigan(rig, h, c) {
  const rib = mix(c.top, c.bottom, .27), ivory = mix(c.trim, cream, .42);
  function skirt(t, a, offset = 0) {
    const pleat = Math.cos(12 * a + .30 * t);
    const r = .46 + (1 - t) * (.208 + .041 * pleat) + offset;
    return [r * Math.sin(a), .37 + .51 * t + .012 * pleat * (1-t), r * Math.cos(a) * .87];
  }
  rig.lower.add(surface(12, 96, (u, v) => skirt(v, u * TAU)), c.bottom, undefined, undefined, undefined, 'tartan');
  rig.lower.add(surface(2, 96,(u,v)=>skirt(v*.031,u*TAU,.003)),mix(c.bottom,c.sole,.24));
  const profile = [[.553, .675], [.568, .706], [.569, .786], [.557, .965], [.485, 1.153],
    [.399, 1.257], [.29, 1.35], [.204, 1.393], [0, 1.40]];
  rig.upper.add(h.lathe(profile.slice(0, 3), 36), rib);
  function radiusAt(y) {
    let i=1;
    while (i<profile.length-1 && y>profile[i][1]) i++;
    const [r0,y0] = profile[i-1], [r1,y1] = profile[i];
    return THREE.MathUtils.lerp(r0,r1,(y-y0)/(y1-y0));
  }
  // Match the stitch rows when the waist is shaped, so the yarn sits on the surface all the way down.
  rig.upper.add(surface(32,48,(u,v)=>{
    const y=.786+v*(1.40-.786), r=radiusAt(y);
    return [r*Math.sin(u*TAU), y, r*Math.cos(u*TAU)];
  }),c.top,undefined,undefined,undefined,'knit');
  function front(x, y, loft = .015) {
    const r = radiusAt(y);
    return [x, y, Math.sqrt(Math.max(.001, r * r - x * x)) + loft];
  }
  rig.upper.add(surface(16, 12, (u, v) => front((u - .5) * v * .43, 1.068 + v * .297,.024)), ivory);
  for (const s of [-1, 1]) {
    rig.upper.add(h.tube([front(s * .211, 1.358,.029), front(s * .125, 1.235,.029),
      front(s * .058, 1.132,.029), front(0, 1.068,.029)], .023, 19), rib);
    // Two continuous strands turn over one another, following the rounded chest.
    for (const phase of [0, Math.PI]) {
      const stitches = Array.from({length: 35}, (_, i) => {
        const t = i / 34, turn = t * 7 * Math.PI + phase;
        return front(s * (.254 + .031 * Math.sin(turn)), .792 + .425 * t, .022 + .010 * Math.cos(turn));
      });
      rig.upper.add(h.tube(stitches, .016, 42), mix(c.top, ivory, .13));
    }
    const collar = (u,v,under) => {
      const x = s * THREE.MathUtils.lerp(.177,.012+.212*u,v);
      const y = THREE.MathUtils.lerp(1.174,1.383-.052*u,v);
      return front(x,y-(under ? .012 : 0), (under ? .049 : .061)+.012*Math.sin(u*Math.PI)*v);
    };
    rig.upper.add(surface(8,10,(u,v)=>collar(u,v,true)), mix(ivory,rib,.25));
    rig.upper.add(surface(8,10,(u,v)=>collar(u,v,false)),ivory);
  }
  rig.upper.add(h.ball(12,8),mix(rib,brass,.36),front(0,1.205,.038),[.023,.023,.012]);
  rig.upper.add(surface(16,4,(u,v)=>front((u-.5)*.049,.785+v*.285,.023)),rib);
  for (const y of [.818,.929,1.041]) rig.upper.add(h.ball(12,8),brass,front(0,y,.043),[.022,.022,.013],undefined,'metal');
  for (const arm of rig.arms) {
    // The cuff and balloon sleeve share the elbow deformation.
    arm.sculpt.add(h.lathe([[.134,-.398],[.157,-.394],[.165,-.375],[.168,-.310]],32), rib);
    arm.sculpt.add(h.lathe([[.168,-.310],[.202,-.291],[.214,-.25],[.205,-.17],
      [.197,-.06],[.185,.034],[.149,.097],[.079,.132],[0,.14]],32), c.top,undefined,undefined,undefined,'knit');
  }
  schoolShoes(rig, h, c, ivory, false);
}

export function dressGpt(rig, look, colors, helpers) {
  switch (look.outfit) {
    case 'hanbokSkirt': wrappedOutfit(rig, look, helpers, colors, false); return true;
    case 'modernHanbok': wrappedOutfit(rig, look, helpers, colors, true); return true;
    case 'varsity': varsity(rig, helpers, colors); return true;
    case 'cardigan': campusCardigan(rig, helpers, colors); return true;
    case 'leather': motoJacket(rig, helpers, colors); return true;
    default: return false;
  }
}
