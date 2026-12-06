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
  assert.equal(worldRoute(place('gate'), 'plaza'), '/student');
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
