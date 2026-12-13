const assert = require('node:assert/strict');
const test = require('node:test');

test('practicum teacher keeps a grip on the textbook throughout a stride on each build', async () => {
  const { THREE, CHOICES, makeCharacter } = await import('../src/lib/campus/character3d/clay3d.js');
  for (const body of ['cute', 'idol']) for (const gender of ['m', 'f']) {
    const teacher = makeCharacter({ body, gender, outfit: 'teacherPracticum', palette: CHOICES.palette[35],
      hair: 'ponytail', hairColor: CHOICES.hairColor[1], skin: CHOICES.skin[0], eyes: 'puppy', brows: 'soft', face: 'round' });
    const book = teacher.getObjectByName('Practicum textbook');
    book.geometry.computeBoundingBox();
    const wrists = book.parent.children.filter(part => part.isGroup && part.position.y === 1.2)
      .map(shoulder => shoulder.children.find(part => part.isGroup).children[0]);
    assert.equal(wrists.length, 2);
    for (let frame = 0; frame < 30; frame++) {
      teacher.userData.pose('walk', frame / 30);
      teacher.updateMatrixWorld(true);
      wrists.forEach((wrist, index) => {
        const palm = book.worldToLocal(wrist.localToWorld(new THREE.Vector3(0, -.08, .008)));
        assert.ok(book.geometry.boundingBox.distanceToPoint(palm) < .07, body + '/' + gender + ' lost contact');
        assert.ok((index ? palm.x : -palm.x) > .15 && palm.z > 0, 'palms must hold opposite edges of the front cover');
      });
    }
  }
});
