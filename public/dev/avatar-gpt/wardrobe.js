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

// A bell-shaped chima with alternating raised and recessed folds. The hem borders and
// wrap panel use the same radius function, so the borders follow each fold on either body.
function chima(rig, h, c, short) {
  const hem = short ? .43 : .25, top = .91, flare = short ? .235 : .36;
  function textile(t, a, offset = 0) {
    const fold = Math.cos(12 * a + t * .33) * .035 + Math.cos(24 * a + t * .66) * .007;
    const r = .474 + flare * Math.pow(1 - t, .83) + (1 - t) * fold + offset;
    return [Math.sin(a) * r, hem + t * (top - hem), Math.cos(a) * r];
  }
  function section(t0, t1, color) {
    rig.lower.add(surface(Math.max(2, Math.ceil((t1 - t0) * 10)), 96,
      (u, v) => textile(t0 + (t1 - t0) * v, u * TAU)), color);
  }
  section(0, .045, mix(c.bottom, 0x25252c, .4));
  section(.045, .10, mix(c.bottom, c.trim, .25));
  section(.10, 1, c.bottom);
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
  } else {
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12;
      rig.lower.add(surface(2, 2, (u, v) => {
        const width = .038 * (1 - Math.abs(2 * v - 1)) + .004;
        return textile(.13 + .085 * v, a + (2 * u - 1) * width, .007);
      }), mix(c.bottom, c.trim, .46));
    }
  }
}

function wrapJacket(rig, h, c, modern) {
  h.torso(rig, c.top, modern ? .85 : .80, 1.045);
  for (const arm of rig.arms) {
    arm.sculpt.add(h.lathe([[.153, -.429], [.193, -.428], [.202, -.41], [.204, -.371]], 28), c.trim);
    arm.sculpt.add(h.lathe([[.204, -.371], [.203, -.354]], 28), c.accent);
    arm.sculpt.add(h.lathe([[.203, -.354], [.202, -.32], [.196, -.27], [.188, -.22], [.181, -.18],
      [.179, -.14], [.175, -.06], [.168, .017], [.138, .088], [.089, .126], [0, .146]], 28), c.top);
  }
  const inner = mix(c.trim, 0xfff8ea, .52);
  ribbon(rig.upper, [
    [[.145, 1.39, .18], [.275, 1.35, .16]], [[.052, 1.29, .398], [.170, 1.25, .399]],
    [[-.045, 1.161, .489], [.062, 1.135, .50]],
  ], inner);
  ribbon(rig.upper, [
    [[-.28, 1.35, .17], [-.15, 1.395, .17]], [[-.223, 1.26, .381], [-.105, 1.316, .363]],
    [[-.13, 1.135, .489], [-.024, 1.198, .477]], [[.016, 1.023, .552], [.126, 1.080, .536]],
    [[.10, .982, .55], [.19, 1.035, .536]],
  ], inner);
  rig.upper.add(h.tube([[-.22, 1.26, .383], [-.13, 1.135, .491], [.016, 1.023, .554], [.105, .982, .552]], .012, 10),
    mix(c.top, c.bottom, .33));

  const tie = mix(c.accent, c.bottom, .16), knot = [.135, 1.014, .585];
  ribbon(rig.upper, [
    [[.122, .986, .585], [.163, 1.042, .60]], [[.246, .994, .588], [.234, 1.10, .58]],
    [[.326, 1.024, .544], [.309, 1.111, .544]],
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
  flower(rig.upper, h, [.133, 1.016, .626], .034, inner, brass);
}

function wrappedOutfit(rig, h, c, modern) {
  chima(rig, h, c, modern);
  wrapJacket(rig, h, c, modern);
  h.socks(rig, mix(c.trim, cream, .38), modern ? .24 : .16);
  if (modern) {
    h.kicks(rig, c);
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

function varsity(rig, h, c) {
  const stripe = mix(c.trim, cream, .4), knit = mix(c.top, c.bottom, .46);
  // Common boundary rings make the ribbing part of the garment surface.
  rig.upper.add(h.lathe([[.546, .698], [.564, .708], [.574, .740]], 36), knit);
  rig.upper.add(h.lathe([[.574, .740], [.578, .761]], 36), stripe);
  rig.upper.add(h.lathe([[.578, .761], [.583, .793], [.585, .82]], 36), knit);
  rig.upper.add(h.lathe([[.585, .82], [.591, .853], [.579, .97], [.551, 1.04], [.484, 1.17], [.414, 1.25], [.29, 1.345], [.20, 1.395], [0, 1.40]], 36), c.top);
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
    rig.upper.add(h.tube([[s * .28, .89, .515], [s * .342, .942, .477], [s * .383, .976, .435]], .021, 5), knit);
  }
  // A chenille G, proud of its contrasting felt patch.
  const patch = [-.254, 1.084, .48], patchAngle = [-.16, -.46, 0];
  rig.upper.add(h.ball(16, 10), stripe, patch, [.123, .128, .036], patchAngle);
  const letter = [[.048, .049], [.012, .068], [-.046, .054], [-.063, -.004], [-.044, -.055],
    [.012, -.067], [.052, -.044], [.052, -.003], [.01, -.003]].map(([x, y]) => [x, y, .039]);
  rig.upper.add(h.tube(letter, .015, 19), mix(c.accent, c.bottom, .46), patch, undefined, patchAngle);
  tailoredTrousers(rig, h, c.bottom, .215);
  h.kicks(rig, c);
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
  tailoredTrousers(rig, h, c.bottom, .203);
  h.kicks(rig, c);
}

export function dressGpt(rig, look, colors, helpers) {
  switch (look.outfit) {
    case 'hanbokSkirt': wrappedOutfit(rig, helpers, colors, false); return true;
    case 'modernHanbok': wrappedOutfit(rig, helpers, colors, true); return true;
    case 'varsity': varsity(rig, helpers, colors); return true;
    case 'leather': motoJacket(rig, helpers, colors); return true;
    default: return false;
  }
}
