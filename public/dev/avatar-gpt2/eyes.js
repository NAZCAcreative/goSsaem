import * as THREE from 'three';

// The white, moving iris and catchlights are painted on one curved lens. The pupil
// stays inside the eye even when the character looks to the side.
const lensShapes = new Map();
function lens(kind, side) {
  const id = [kind.w, kind.h, kind.lid, kind.line, kind.lashes, side].join('/');
  if (lensShapes.has(id)) return lensShapes.get(id);
  const width = kind.w * 1.15, height = kind.h * 1.04;
  const point = (x, y, radius) => {
    const corner = x * x, lid = y > 0 ? 1 - (kind.lid || 0) : .84;
    return [x * width, (y * lid * (1 - corner * .24) + side * x * .045) * height, .024 + .042 * (1 - radius * radius) - .018 * corner];
  };
  const positions = [0, 0, .066], uv = [.5, .5], indices = [];
  const rings = 6, segments = 40;
  for (let row = 1; row <= rings; row++) {
    const r = row / rings, start = 1 + (row - 1) * segments;
    for (let j = 0; j < segments; j++) {
      const angle = j / segments * Math.PI * 2, x = r * Math.cos(angle), y = r * Math.sin(angle);
      positions.push(...point(x, y, r)); uv.push((x + 1) / 2, (y + 1) / 2);
      const a = start + j, b = start + (j + 1) % segments;
      if (row === 1) indices.push(0, a, b);
      else indices.push(a - segments, a, b, a - segments, b, b - segments);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shape.setIndex(indices);

  // The silk-screened lash hugs the upper rim and tapers into a single outer flick.
  const edge = [], triangles = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28, a = (1 - t) * Math.PI;
    const [x, y, z] = point(side * Math.cos(a), Math.sin(a), 1);
    const wing = Math.max(0, (t - .82) / .18) ** 2;
    const w = Math.sin(Math.PI * t) ** .66 * (kind.line || kind.lashes ? .025 : .014);
    const tipX = x + side * wing * (kind.lashes ? .031 : .015);
    const tipY = y + wing * .021;
    edge.push(tipX, tipY - w * .28, z + .003, tipX, tipY + w * .72, z + .004);
    if (i) { const j = i * 2; triangles.push(j - 2, j, j + 1, j - 2, j + 1, j - 1); }
  }
  for (let i = 0; i < (kind.lashes || 0); i++) {
    const a = .32 + i * .18;
    const [x, y, z] = point(side * Math.cos(a), Math.sin(a), 1);
    const base = edge.length / 3;
    edge.push(x - side * .008, y, z + .005, x + side * .009, y - .004, z + .005,
      x + side * (.030 - i * .004), y + .021, z + .007);
    triangles.push(base, base + 1, base + 2);
  }
  const lash = new THREE.BufferGeometry();
  lash.setAttribute('position', new THREE.Float32BufferAttribute(edge, 3));
  lash.setIndex(triangles);
  const pair = { shape, lash };
  lensShapes.set(id, pair);
  return pair;
}

const lashInk = new THREE.MeshBasicMaterial({ color: 0x3b2529, side: THREE.DoubleSide });
const vertexShader = `
  varying vec2 eyeUV;
  void main() {
    eyeUV = uv * 2.0 - 1.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const fragmentShader = `
  uniform vec3 irisTone;
  uniform vec3 irisLight;
  uniform vec3 scleraTone;
  uniform vec2 gaze;
  uniform vec2 irisSize;
  uniform float pupilSize;
  uniform float sparkle;
  varying vec2 eyeUV;
  float disc(vec2 p, vec2 radius) {
    float d = length(p / radius);
    return 1.0 - smoothstep(1.0 - fwidth(d), 1.0 + fwidth(d), d);
  }
  void main() {
    vec2 irisUV = (eyeUV - gaze - vec2(0.0, .11)) / irisSize;
    float r = length(irisUV);
    float aa = clamp(fwidth(r), .008, .18);
    float angle = atan(irisUV.y, irisUV.x);
    float fiber = .5 + .5 * sin(23.0 * angle + 2.8 * r) * sin(7.0 * angle - 3.0 * r);
    float lower = smoothstep(-.10, .76, -irisUV.y);
    float ring = smoothstep(.30, .56, r) * (1.0 - smoothstep(.86, 1.0, r));
    vec3 lit = mix(irisTone, irisLight, lower * ring * (.59 + .38 * fiber));
    lit *= 1.0 - .42 * smoothstep(.15, 1.0, irisUV.y);
    vec3 rim = irisTone * .32;
    vec3 iris = mix(lit, rim, smoothstep(.76, .97, r));
    iris = mix(irisTone * .095 + vec3(.007, .004, .005), iris, smoothstep(pupilSize - aa, pupilSize + aa, r));
    vec3 white = scleraTone * (1.0 - .20 * smoothstep(.14, 1.0, eyeUV.y) - .07 * smoothstep(.72, 1.0, length(eyeUV)));
    vec3 paint = mix(iris, white, smoothstep(1.0 - aa, 1.0 + aa, r));
    float key = disc(eyeUV - vec2(-.245, .40), vec2(.153, .204));
    float bounce = disc(eyeUV - vec2(.24, -.34), vec2(.062, .049)) * (.48 + .32 * sparkle);
    paint = mix(paint, vec3(1.0, .976, .905), max(key * .98, bounce));
    gl_FragColor = vec4(paint, 1.0);
    #include <colorspace_fragment>
  }
`;

export function makeStudioEye(kind, tone, side) {
  const { shape, lash } = lens(kind, side);
  const size = kind.iris ?? kind.pupil * 1.30;
  const color = new THREE.Color(kind.iris ? tone : 0x352b29);
  const highlight = color.clone().lerp(new THREE.Color(0xffdfa6), .48);
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader,
    uniforms: {
      irisTone: { value: color }, irisLight: { value: highlight },
      scleraTone: { value: new THREE.Color(kind.dark ? 0x362b31 : 0xfff7ed) },
      gaze: { value: new THREE.Vector2() },
      irisSize: { value: new THREE.Vector2(Math.min(.92, size * 1.08), Math.min(1.03, size * 1.21)) },
      pupilSize: { value: Math.min(.78, kind.pupil / size) }, sparkle: { value: kind.sparkle ? 1 : 0 },
    },
  });
  material.userData.owned = true;
  const group = new THREE.Group();
  group.add(new THREE.Mesh(shape, material), new THREE.Mesh(lash, lashInk));
  group.rotation.z = side * (kind.tilt || 0);
  return { group, gaze: material.uniforms.gaze.value };
}
