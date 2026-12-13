const assert = require('node:assert/strict');
const test = require('node:test');

test('hair covers the exposed sides and back of the scalp below a high hat', async () => {
  const { THREE, CHOICES, makeCharacter } = await import('../src/lib/campus/character3d/clay3d.js');
  for (const [hair, hat] of [['braids', 'jeonrip'], ['long', 'sailorCap']]) {
    const actor = makeCharacter({
      gender: 'f', face: 'round', eyes: 'round', brows: 'soft', hair, hat,
      skin: CHOICES.skin[9], hairColor: CHOICES.hairColor[7], eyeColor: CHOICES.eyeColor[0],
      outfit: 'hanbokSkirt', palette: CHOICES.palette[0],
    });
    actor.updateMatrixWorld(true);
    const face = actor.getObjectByName('Face'), head = face.parent;
    for (const y of [.36, .48]) {
      const center = head.localToWorld(new THREE.Vector3(0, y, 0));
      for (const angle of [-3.12, -2.3, -1.6, 1.6, 2.3, 3.12]) {
        const origin = head.localToWorld(new THREE.Vector3(2 * Math.sin(angle), y, 2 * Math.cos(angle)));
        const ray = new THREE.Raycaster(origin, center.clone().sub(origin).normalize());
        const hits = ray.intersectObjects(head.children);
        const scalp = hits.find(hit => hit.object === face);
        assert.ok(scalp && hits[0].distance < scalp.distance, `${hair} under ${hat}: exposed scalp at ${angle}, ${y}`);
      }
    }
  }
});

test('the braided cap covers the scalp just behind both ears', async () => {
  const { THREE, CHOICES, makeCharacter } = await import('../src/lib/campus/character3d/clay3d.js');
  for (const shape of CHOICES.face) {
    const actor = makeCharacter({
      gender: 'f', face: shape, hair: 'braids', hat: 'hwagwan', eyes: 'round', brows: 'soft',
      skin: CHOICES.skin[1], hairColor: CHOICES.hairColor[1], outfit: 'banquetGisaeng', palette: CHOICES.palette[27],
    });
    actor.updateMatrixWorld(true);
    const head = actor.getObjectByName('Face').parent;
    for (const y of [-.17, -.24]) {
      const center = head.localToWorld(new THREE.Vector3(0, y, 0));
      for (const angle of [-2.48, -2.18, -1.92, 1.92, 2.18, 2.48]) {
        const origin = head.localToWorld(new THREE.Vector3(2 * Math.sin(angle), y, 2 * Math.cos(angle)));
        const ray = new THREE.Raycaster(origin, center.clone().sub(origin).normalize());
        const [hit] = ray.intersectObjects(head.children);
        const material = Array.isArray(hit.object.material) ? hit.object.material[hit.face.materialIndex] : hit.object.material;
        assert.match(material.customProgramCacheKey(), /-hair$/, `${shape}: scalp showing behind the ear at ${angle}, ${y}`);
      }
    }
  }
});
