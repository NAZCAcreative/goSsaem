const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Load the campus map modules with the same CommonJS setup as the plaza room suite.
const modules = new Map();
function campusModule(name) {
  if (modules.has(name)) return modules.get(name);
  const file = path.resolve(__dirname, '../src/lib/campus', name + '.ts');
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const result = {};
  modules.set(name, result);
  new Function('exports', 'require', code)(result, campusModule);
  return result;
}
const { gateScene, gateSpots, GATE_SPOTS } = campusModule('./gate-map');
const { seasonAt, paintedSeason } = campusModule('./season');
const GATE_SCENE = gateScene('winter');
const { createCrowd } = campusModule('./gate-crowd');
const { PLAZA_SCENE } = campusModule('./scene-map');
const { ROOM_IDS, roomScene, roomPlan, isRoomId } = campusModule('./room-maps');
const { encodeTravelPose } = campusModule('./plaza-protocol');
const { readGatePose } = campusModule('./gate-room');

test('gate peers read running and existing walking poses from the same channel', () => {
  const walk = { ...GATE_SCENE.spawn, facing: 'left', motion: 'walk' };
  const run = { ...walk, motion: 'run' };
  const sent = encodeTravelPose(run);
  assert.deepEqual(sent, { ...walk, running: true });
  assert.deepEqual(readGatePose(sent, GATE_SCENE), run);
  assert.deepEqual(readGatePose(walk, GATE_SCENE), walk);
  assert.deepEqual(encodeTravelPose(walk), walk);
  assert.equal(readGatePose({ ...sent, x: -1 }, GATE_SCENE), null);
});

test('a visitor can walk from the forecourt up the steps to the gate, but not through the wall', () => {
  const door = GATE_SCENE.entrances.gate;
  assert.ok(GATE_SCENE.walkable(GATE_SCENE.spawn));
  assert.equal(GATE_SCENE.entranceAt(door), 'gate');
  assert.equal(GATE_SCENE.entranceAt(GATE_SCENE.spawn), null);
  const route = GATE_SCENE.nav.routeTo({ x: 120, y: 800 }, door);
  assert.ok(route && route.length >= 1, 'the gate is reachable from the far corner');
  assert.deepEqual([route.at(-1).x, route.at(-1).y], [door.x, door.y]);
  for (const blocked of [{ x: 740, y: 440 }, { x: 215, y: 620 }, { x: 990, y: 480 }, { x: 1200, y: 400 }, { x: 60, y: 990 }])
    assert.equal(GATE_SCENE.walkable(blocked), false);
});

test('each map keeps its own walking mesh', () => {
  assert.notEqual(GATE_SCENE.nav, PLAZA_SCENE.nav);
  assert.equal(PLAZA_SCENE.walkable(PLAZA_SCENE.spawn), true);
  assert.equal(PLAZA_SCENE.nav.routeTo(PLAZA_SCENE.spawn, { x: 762, y: 450 }) === null, PLAZA_SCENE.walkable({ x: 762, y: 450 }) === false);
});

test('the waiting visitors stroll near their spots and never leave the forecourt', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const crowd = createCrowd(GATE_SCENE, GATE_SPOTS.map(spot => ({ spot, eightWay: false })), random);
  const walked = new Set();
  for (let tick = 0; tick < 3000; tick++) {
    crowd.step(110).forEach((pose, index) => {
      assert.ok(GATE_SCENE.walkable(pose), 'visitor ' + index + ' stays on the paving');
      assert.ok(Math.abs(pose.x - GATE_SPOTS[index].x) <= 125 && Math.abs(pose.y - GATE_SPOTS[index].y) <= 60);
      if (pose.motion === 'walk') walked.add(index);
    });
  }
  assert.equal(walked.size, GATE_SPOTS.length);
});

test('the campus follows the Korean calendar and falls back to a painted season', () => {
  assert.equal(seasonAt(new Date('2026-12-04T00:00:00Z')), 'winter');
  assert.equal(seasonAt(new Date('2026-02-28T14:59:00Z')), 'winter');
  assert.equal(seasonAt(new Date('2026-02-28T15:00:00Z')), 'spring'); // 1 March, midnight in Seoul
  assert.equal(seasonAt(new Date('2026-07-15T00:00:00Z')), 'summer');
  assert.equal(seasonAt(new Date('2026-10-01T00:00:00Z')), 'autumn');
  assert.equal(paintedSeason('spring', ['summer', 'autumn', 'winter']), 'summer');
  assert.equal(paintedSeason('winter', ['spring']), 'spring');
  assert.equal(gateScene('autumn').image, '/campus/maps/gate/autumn.webp');
  assert.equal(gateScene('spring').image, '/campus/maps/gate/spring-front.webp');
  for (const season of ['spring', 'summer']) {
    const scene = gateScene(season), door = scene.entrances.gate;
    assert.ok(scene.walkable(scene.spawn) && scene.walkable(door.arrow) && scene.entranceAt(door) === 'gate');
    assert.ok(scene.nav.routeTo(scene.spawn, door), season + ': the gate can be reached');
    for (const spot of gateSpots(season)) assert.ok(scene.walkable(spot), season + ': visitors stand on the paving');
  }
});

test('every door has floor arrows that start on walkable ground outside the doorway and lead to it', () => {
  const scenes = [gateScene('winter'), PLAZA_SCENE, ...ROOM_IDS.map(roomScene)];
  for (const scene of scenes) {
    for (const door of Object.values(scene.entrances)) {
      assert.ok(door.arrow, scene.id + '/' + door.id + ' has guide arrows');
      assert.ok(scene.walkable(door.arrow), scene.id + '/' + door.id + ' arrows start on the floor');
      assert.equal(scene.entranceAt(door.arrow), null, 'arriving at the arrows does not send you back through the door');
      assert.equal(scene.entranceAt(door), door.id);
      assert.ok(scene.nav.routeTo(door.arrow, { x: door.x, y: door.y }), scene.id + '/' + door.id + ' is reachable along its arrows');
    }
  }
});

test('each room starts you inside, away from the exit, with its characters on the floor', () => {
  assert.equal(isRoomId('cafe'), true);
  assert.equal(isRoomId('plaza'), false);
  for (const id of ROOM_IDS) {
    const scene = roomScene(id), plan = roomPlan(id);
    assert.equal(scene, roomScene(id));
    assert.ok(scene.walkable(scene.spawn));
    assert.equal(scene.entranceAt(scene.spawn), null);
    assert.ok(scene.nav.routeTo(scene.spawn, scene.entrances.exit));
    for (const spot of [...plan.spots, plan.host].filter(Boolean)) assert.ok(scene.walkable(spot), id + ' character stands on the floor');
  }
});

test('every campus animal is reachable and its whole patrol stays clear of arrivals, doors and scenery', () => {
  const { animalsForMap } = campusModule('./campus-animals');
  const { inPolygon } = campusModule('./plaza-map');
  const { GATE_SEASONS } = campusModule('./gate-map');
  const scenes = [...GATE_SEASONS.map(gateScene), PLAZA_SCENE, ...ROOM_IDS.map(id => roomScene(id))];
  const palettes = { bird: new Set(), cat: new Set(), dog: new Set() };
  assert.deepEqual(animalsForMap('unknown'), []);
  assert.deepEqual(animalsForMap('__proto__'), []);
  for (const scene of scenes) {
    const animals = animalsForMap(scene.id), doors = Object.values(scene.entrances);
    assert.ok(animals.length >= 1 && animals.length <= 2, scene.id);
    assert.equal(new Set(animals.map(animal => animal.id)).size, animals.length);
    const arrivals = [scene.spawn, ...doors.map(door => door.arrow)];
    const host = isRoomId(scene.id) && roomPlan(scene.id).host;
    for (const animal of animals) {
      const label = scene.id + '/' + animal.id;
      palettes[animal.species].add(animal.palette);
      for (const copy of [animal.name, animal.action, animal.reaction]) assert.ok(copy.ko && copy.en, label);
      assert.ok(animal.stops.length >= 2, label);
      for (const arrival of arrivals) assert.ok(scene.nav.routeTo(arrival, animal.stops[0]), label + ' reachable from arrival');
      const samples = [];
      for (const [i, start] of animal.stops.entries()) {
        const end = animal.stops[(i + 1) % animal.stops.length];
        assert.ok(scene.nav.clearSegment(start, end), label + ' has walkable segments');
        const length = Math.hypot(end.x - start.x, end.y - start.y);
        if (animal.species === 'bird') {
          assert.ok(length >= 200, label + ' has room to take off, fly and land on each leg');
          assert.ok(Math.min(start.y, end.y) > 130, label + ' remains on the plate at full flight height');
        }
        const steps = Math.ceil(length / 8);
        assert.ok(steps > 0, label + ' has distinct stops');
        for (let n = 0; n <= steps; n++) {
          samples.push({ x: start.x + (end.x - start.x) * n / steps, y: start.y + (end.y - start.y) * n / steps });
        }
      }
      if (animal.species === 'bird') {
        // The flock may land anywhere inside this triangle and fly curved routes across it.
        assert.equal(animal.stops.length, 3);
        const [a, b, c] = animal.stops;
        const divisions = Math.ceil(Math.max(Math.hypot(a.x - b.x, a.y - b.y), Math.hypot(a.x - c.x, a.y - c.y)) / 5);
        for (let u = 0; u <= divisions; u++) for (let v = 0; v <= divisions - u; v++) {
          samples.push({ x: a.x + (u * (b.x - a.x) + v * (c.x - a.x)) / divisions,
            y: a.y + (u * (b.y - a.y) + v * (c.y - a.y)) / divisions });
        }
      }
      for (const p of samples) {
        for (const dx of [-22, 0, 22]) {
          const foot = { x: p.x + dx, y: p.y };
          assert.ok(scene.walkable(foot) && !scene.entranceAt(foot), label + ' stands on open ground');
          assert.ok(!scene.scenery.some(prop => p.y < prop.depth && inPolygon(foot, prop.outline)), label + ' remains visible');
        }
        for (const arrival of arrivals) assert.ok(Math.hypot(p.x - arrival.x, p.y - arrival.y) > 60, label + ' leaves arrival clear');
        if (host) assert.ok(Math.hypot(p.x - host.x, p.y - host.y) > 60, label + ' leaves host clear');
        for (const door of doors) {
          const dx = door.x - door.arrow.x, dy = door.y - door.arrow.y;
          const t = Math.max(0, Math.min(1, ((p.x - door.arrow.x) * dx + (p.y - door.arrow.y) * dy) / (dx * dx + dy * dy)));
          assert.ok(Math.hypot(p.x - door.arrow.x - t * dx, p.y - door.arrow.y - t * dy) > 60, label + ' leaves arrows clear');
        }
      }
    }
  }
  for (const [species, colors] of Object.entries(palettes)) {
    assert.deepEqual([...colors].sort(), [0, 1, 2, 3], species + ' has four coat or plumage colors across the campus');
  }
});

test('bird flocks vary in size, converge onto one flight and then land independently across each habitat', () => {
  const { animalsForMap } = campusModule('./campus-animals');
  const { createBirdFlock, planBirdFlight, birdPosition } = campusModule('./bird-flock');
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  let seed = 42;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const map of ['gate', 'plaza', 'garden', 'hill']) {
    const corners = animalsForMap(map).find(animal => animal.species === 'bird').stops;
    const sizes = new Set(), directions = new Set(), endings = new Set();
    for (let visit = 0; visit < 32; visit++) {
      const flock = createBirdFlock(corners, random);
      let perches = flock.map(member => member.perch);
      assert.deepEqual(perches[0], corners[0], 'the local bird is discoverable on arrival');
      sizes.add(flock.length);
      for (let cycle = 0; cycle < 3; cycle++) {
        const tracks = planBirdFlight(corners, perches, random);
        const early = tracks.map(track => birdPosition(track, 2450));
        const late = tracks.map(track => birdPosition(track, 3500));
        const lead = late[0].point, prev = early[0].point;
        directions.add(Math.sign(lead.x - prev.x));
        for (const [i, track] of tracks.entries()) {
          assert.ok(distance(perches[i], track.land) > 35, 'a solo bird chooses a new perch');
          assert.equal(early[i].phase, 'together');
          assert.equal(late[i].phase, 'together');
          assert.ok(late[i].height >= 70 && late[i].height <= 130);
          assert.ok(Math.abs((late[i].point.x - early[i].point.x) - (lead.x - prev.x)) < .001, 'the flock shares a heading');
          assert.ok(Math.abs((late[i].point.y - early[i].point.y) - (lead.y - prev.y)) < .001);
          if (i) assert.ok(distance(late[i].point, lead) > 18, 'distinct flight positions');
          assert.equal(birdPosition(track, track.gatherMs + track.cruiseMs + 150).phase, 'solo');
          assert.deepEqual(birdPosition(track, 10000), { point: track.land, height: 0, phase: 'perched', finished: true });
        }
        assert.ok(new Set(tracks.map(track => track.soloMs)).size === tracks.length, 'separate landing times');
        assert.ok(distance(tracks[0].land, tracks[1].land) > 90, 'the first two landing places are separated');
        perches = tracks.map(track => track.land);
        endings.add(JSON.stringify(perches[0]));
      }
    }
    assert.deepEqual([...sizes].sort(), [2, 3, 4]);
    assert.deepEqual([...directions].sort(), [-1, 1]);
    assert.equal(endings.size, 96, map + ' varies across flights and visits');
  }
});

test('the first flock scatters into independent outings with staggered takeoffs and different arcs before regrouping', () => {
  const { animalsForMap } = campusModule('./campus-animals');
  const { nextBirdOuting, planSoloFlights, birdPosition } = campusModule('./bird-flock');
  let seed = 25;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const outings = [];
  for (let i = 0; i < 50; i++) outings.push(nextBirdOuting(outings.slice(-2), random));
  assert.deepEqual(outings.slice(0, 2), ['flock', 'solo']);
  assert.ok(outings.some((kind, i) => kind === outings[i + 1]), 'visits vary beyond a fixed alternation');
  assert.ok(outings.every((kind, i) => kind !== outings[i + 1] || kind !== outings[i + 2]), 'the flock always regroups');
  for (const map of ['gate', 'plaza', 'garden', 'hill']) {
    const corners = animalsForMap(map).find(animal => animal.species === 'bird').stops;
    let perches = [...corners];
    let paths = new Set();
    for (let outing = 0; outing < 40; outing++) {
      const tracks = planSoloFlights(corners, perches, random);
      const departures = [...tracks].sort((a, b) => a.delay - b.delay);
      assert.ok(departures[1].delay - departures[0].delay > 400);
      const midTakeoff = departures[0].delay + 390;
      assert.equal(birdPosition(departures[0], midTakeoff).phase, 'solo');
      assert.equal(birdPosition(departures[1], midTakeoff).phase, 'perched');
      assert.equal(new Set(tracks.map(track => JSON.stringify(track.bend))).size, tracks.length);
      for (const track of tracks) {
        const half = birdPosition(track, track.delay + track.duration / 2);
        assert.equal(half.phase, 'solo');
        assert.ok(half.height > 70 && half.height < 130);
        assert.deepEqual(birdPosition(track, 10000), { point: track.land, height: 0, phase: 'perched', finished: true });
        paths.add(JSON.stringify(half.point));
      }
      perches = tracks.map(track => track.land);
    }
    assert.equal(paths.size, 120);
  }
});

test('the campus map sends each visitor only where they may go', () => {
  const { WORLD_MAP, WORLD_PLACES, worldVisit, worldRoute } = campusModule('./world-map');
  const place = id => WORLD_PLACES.find(item => item.id === id);
  for (const item of WORLD_PLACES) {
    assert.ok(item.x > 0 && item.x < WORLD_MAP.width && item.y > 0 && item.y < WORLD_MAP.height, item.id);
    assert.equal(!!item.fog, item.access === 'soon', item.id + ' fog');
  }
  assert.equal(worldVisit(place('gate'), 'gate', true), 'here');
  assert.equal(worldVisit(place('plaza'), 'gate', true), 'enrol');
  assert.equal(worldVisit(place('festival'), 'gate', true), 'enrol');
  assert.equal(worldVisit(place('cafe'), 'plaza', false), 'go');
  assert.equal(worldVisit(place('hall'), 'plaza', false), 'go');
  assert.equal(worldVisit(place('gate'), 'plaza', false), 'go');
  assert.equal(worldRoute(place('plaza'), 'cafe'), '/student/campus/plaza?from=cafe');
  assert.equal(worldRoute(place('library'), 'plaza'), '/student/campus/room/library');
  assert.equal(worldVisit(place('hall'), 'plaza', false, true), 'go');
  assert.equal(worldVisit(place('garden'), 'plaza', false), 'go');
  assert.equal(worldRoute(place('plaza'), 'hall'), '/student/campus/plaza?from=hall');
  // A student's home is the plaza, so walking out to the gate says where they came from.
  assert.equal(worldRoute(place('gate'), 'plaza'), '/student?from=plaza');
});

test('lanes lead on to the garden and the hill, and you arrive beside the door you came through', () => {
  const { roomDoorRoute } = campusModule('./room-maps');
  assert.equal(roomDoorRoute('living', 'garden'), '/student/campus/room/garden?from=living');
  assert.equal(roomDoorRoute('garden', 'exit'), '/student/campus/room/living?from=garden');
  assert.equal(roomDoorRoute('hill', 'exit'), '/student/campus/room/learning?from=hill');
  assert.equal(roomDoorRoute('living', 'market'), null, 'a shop that has not opened leads nowhere');
  assert.deepEqual(roomScene('living', 'garden').spawn, roomPlan('living').doors.garden.arrow);
  assert.deepEqual(roomScene('living', 'plaza').spawn, roomPlan('living').spawn);
  assert.equal(roomScene('festival').walkable({ x: 540, y: 460 }), false, 'benches are walked around');
  const { roomDoorStudentOnly } = campusModule('./room-maps');
  assert.equal(roomDoorRoute('hall', 'classroom'), '/student/campus/room/classroom?from=hall');
  assert.equal(roomDoorStudentOnly('hall', 'classroom'), true, 'the classroom door is for full students');
  assert.equal(roomDoorStudentOnly('hall', 'club'), false);
  assert.equal(roomDoorRoute('classroom', 'exit'), '/student/campus/room/hall?from=classroom');
  assert.equal(roomDoorRoute('festival', 'exit'), '/student/campus/room/hall?from=festival');
  assert.deepEqual(roomScene('hall', 'club').spawn, roomPlan('hall').doors.club.arrow);
  for (const id of ['living', 'learning']) assert.ok(PLAZA_SCENE.nav.routeTo(PLAZA_SCENE.spawn, PLAZA_SCENE.entrances[id]), id + ' lane is reachable from the plaza');
});
