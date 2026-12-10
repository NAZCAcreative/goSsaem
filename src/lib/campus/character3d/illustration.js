/* eslint-disable */
// Generated from public/dev/avatar-best/illustration.js by scripts/sync-character3d.cjs. Edit that file, then run the script.
// Keep the local colour of skin, wool and hair readable on a small campus sprite.
// The studio lights still supply contact shadows and a little reflected light.
// Shadows keep their hue and grow richer instead of greying, and hair carries a soft band of light around the crown.
export function paintSurface(material, finish) {
  const skin = finish === 'skin', hair = finish === 'hair';
  material.toneMapped = false;
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 worldNormal = inverseTransformDirection(normal, viewMatrix);
      float facingLight = dot(worldNormal, normalize(vec3(-0.45, 0.72, 0.62)));
      float lightBand = smoothstep(-0.19, 0.06, facingLight);
      vec3 base = diffuseColor.rgb;
      vec3 deep = pow(base, vec3(${skin ? '1.22' : '1.32'})) * ${skin ? 'vec3(.90,.76,.78)' : 'vec3(.80,.74,.86)'};
      vec3 pigment = mix(deep, base, lightBand);
      ${skin ? '' : 'pigment = mix(pigment, base * 1.06 + vec3(.022,.018,.008), smoothstep(.55, .95, facingLight) * .55);'}
      outgoingLight = mix(pigment, outgoingLight, ${skin ? '.11' : '.17'});
      ${hair ? `
      float crown = smoothstep(.30, .46, worldNormal.y) * (1. - smoothstep(.58, .74, worldNormal.y));
      float towardEye = smoothstep(.15, .75, dot(normal, geometryViewDir));
      outgoingLight += (base * .30 + vec3(.060,.052,.046)) * crown * towardEye * (.55 + .45 * lightBand);` : ''}
      float edge = 1. - smoothstep(.04, .22, abs(dot(normal, geometryViewDir)));
      outgoingLight *= 1. - edge * ${skin ? '.12' : '.23'};
      #include <opaque_fragment>
    `);
  };
  material.customProgramCacheKey = () => 'paint2-' + finish;
  return material;
}
