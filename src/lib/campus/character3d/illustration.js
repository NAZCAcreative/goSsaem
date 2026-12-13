/* eslint-disable */
// Generated from public/dev/avatar-best/illustration.js by scripts/sync-character3d.cjs. Edit that file, then run the script.
import * as THREE from 'three';

// Keep the local colour of skin, wool and hair readable on a small campus sprite.
// The studio lights still supply contact shadows and a little reflected light.
// Shadows keep their hue and grow richer instead of greying, and hair carries a soft band of light around the crown.
// The key light's cast shadow is read on its own, so a fringe or a hat brim throws a clean painted shadow on the face.
const SHADOW = /directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*);/;
const lights = THREE.ShaderChunk.lights_fragment_begin.replace(SHADOW,
  'paintLit = $1; paintShadow = min( paintShadow, paintLit ); directLight.color *= paintLit;');

const cover = '#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\n';
export function paintSurface(material, finish) {
  const skin = finish === 'skin', hair = finish === 'hair';
  material.toneMapped = false;
  material.onBeforeCompile = shader => {
    // Skin also looks a little way up its own surface for cover, so the shadow of a fringe, a brim, a chin or a hem
    // drops onto it as a clear band instead of hiding under the edge that casts it.
    if (skin) shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + cover + 'varying vec4 paintDrop;\n#endif')
      .replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
        ${cover}
          vec3 paintUp = vec3(0., 1., 0.) - shadowWorldNormal * shadowWorldNormal.y;
          paintDrop = directionalShadowMatrix[0] * vec4(worldPosition.xyz + paintUp * .085 + shadowWorldNormal * .002, 1.);
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nfloat paintShadow = 1.; float paintLit = 1.;' + (skin ? '\n' + cover + 'varying vec4 paintDrop;\n#endif' : ''))
      .replace('#include <lights_fragment_begin>', lights)
      .replace('#include <opaque_fragment>', `
      vec3 worldNormal = inverseTransformDirection(normal, viewMatrix);
      ${skin ? cover + `
        DirectionalLightShadow dropLight = directionalLightShadows[0];
        float dropped = getShadow(directionalShadowMap[0], dropLight.shadowMapSize, dropLight.shadowIntensity, -.00004, dropLight.shadowRadius, paintDrop);
        // Where the light only grazes the skin the lookup is unreliable and a shadow would stretch far: it fades out there.
        float square = smoothstep(.14, .36, dot(normal, directionalLights[0].direction));
        paintShadow = mix(1., min(paintShadow, dropped), square);
      #endif` : ''}
      float facingLight = dot(worldNormal, normalize(vec3(-0.45, 0.72, 0.62)));
      // A face stays one clear tone: only the side turned well away from the light falls into shade.
      float lightBand = smoothstep(${skin ? '-.62, -.12' : '-.19, .06'}, facingLight);
      lightBand *= mix(1., smoothstep(.30, .62, paintShadow), ${skin ? '.80' : '.70'});
      vec3 base = diffuseColor.rgb;
      base = max(mix(vec3(dot(base, vec3(.2126, .7152, .0722))), base, ${skin ? '1.07' : '1.16'}), 0.);
      vec3 deep = pow(base, vec3(${skin ? '1.20' : hair ? '1.46' : '1.32'})) * ${skin ? 'vec3(.93,.77,.76)' : hair ? 'vec3(.78,.70,.84)' : 'vec3(.80,.74,.86)'};
      vec3 pigment = mix(deep, base, lightBand);
      ${skin ? '' : 'pigment = mix(pigment, base * 1.06 + vec3(.022,.018,.008), smoothstep(.55, .95, facingLight) * .55);'}
      outgoingLight = mix(pigment, outgoingLight, ${skin ? '.11' : '.17'});
      ${hair ? `
      float crown = smoothstep(.34, .46, worldNormal.y) * (1. - smoothstep(.56, .68, worldNormal.y));
      float towardEye = smoothstep(.15, .75, dot(normal, geometryViewDir));
      outgoingLight += (base * .34 + vec3(.062,.054,.047)) * crown * towardEye * (.55 + .45 * lightBand);` : ''}
      float edge = 1. - smoothstep(.04, .22, abs(dot(normal, geometryViewDir)));
      outgoingLight *= 1. - edge * ${skin ? '.12' : '.23'};
      #include <opaque_fragment>
    `);
  };
  material.customProgramCacheKey = () => 'paint7-' + finish;
  return material;
}
