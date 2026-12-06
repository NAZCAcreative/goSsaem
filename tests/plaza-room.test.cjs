const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const ts = require('typescript');

// Load only the room's TypeScript modules with the same CommonJS setup as the other Node suites.
const modules = new Map();
function roomModule(name) {
  if (!name.startsWith('./')) return require(name);
  if (modules.has(name)) return modules.get(name);
  const file = path.resolve(__dirname, '../src/lib/campus', name + '.ts');
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const result = {};
  new Function('exports', 'require', code)(result, roomModule);
  modules.set(name, result);
  return result;
}
const { openPlazaDatabase } = roomModule('./plaza-database');
const { openPlazaRoom } = roomModule('./plaza-server');
const { modelLook, defaultLook, storedAvatarLook } = roomModule('./plaza-avatar');
const { PLAZA_CAPACITY } = roomModule('./plaza-protocol');
const { ENTRANCES, FOUNTAIN } = roomModule('./plaza-map');

async function connect(room, id = randomUUID(), client = randomUUID(), entrance) {
  const events = [];
  const session = await room.join({ id, name: 'Student ' + id.slice(-4), displayFlag: 'school', updatedAt: '2025-01-01' }, client, e => events.push(e), () => {}, undefined, entrance);
  return { id, client, session, events, act: action => room.act(id, client, session, action) };
}

test('봄 기본 학생을 지급하고 예전 맞춤 의상과 다시 선택한 옛 기본 착장은 보존한다', () => {
  const odd='10000000-0000-4000-8000-000000000001', even='10000000-0000-4000-8000-000000000002';
  const oldKen={...modelLook('hana'),model:'ken',hat:'none',bottom:'shorts',shoes:'sneakers'};
  assert.deepEqual(storedAvatarLook(undefined,odd),defaultLook());
  assert.deepEqual(storedAvatarLook(oldKen,odd),defaultLook());
  assert.deepEqual(storedAvatarLook(modelLook('hana'),even),defaultLook());
  const personalized={...oldKen,accessory:'glasses'};
  assert.deepEqual(storedAvatarLook(personalized,odd),personalized);
  assert.deepEqual(storedAvatarLook({version:2,look:oldKen},odd),oldKen);
});

test('광장 회원·채팅·착장의 동시성, 복구와 영속성', async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gossaem-room-'));
  let db = await openPlazaDatabase(directory);
  t.after(async () => { await db.close(); fs.rmSync(directory, { recursive: true, force: true }); });
  let room = await openPlazaRoom(db);
  const hana = await connect(room), ken = await connect(room);
  const nonce = randomUUID(), look = { ...modelLook('miso'), face: 'merry', hat: 'bunny', top: 'jacket', accessory: 'glasses' };
  await t.test('본관에서 나온 학생과 광장에 있던 친구가 첫 위치를 본관 문 앞에서 보고 재연결은 현재 위치를 유지한다', async () => {
    const hall = ENTRANCES.classroom.arrow;
    const visitor = await connect(room, randomUUID(), randomUUID(), 'classroom');
    const self = visitor.events[0].members.find(member => member.id === visitor.id);
    const peer = hana.events.find(event => event.kind === 'member' && event.member.id === visitor.id).member;
    assert.deepEqual([self.x, self.y], [hall.x, hall.y]);
    assert.deepEqual(peer, self);
    const pose = { ...hall, y: hall.y + 12, facing: 'front', motion: 'walk' };
    assert.equal((await visitor.act({ kind: 'pose', sequence: 1, pose })).status, 200);
    const resumed = await connect(room, visitor.id, visitor.client, 'classroom');
    const current = resumed.events[0].members.find(member => member.id === visitor.id);
    assert.deepEqual([current.x, current.y], [pose.x, pose.y]);
    room.leave(resumed.id, resumed.client, resumed.session);
  });
  await t.test('공개 국기 변경을 상대에게 전송하고 이전 상태가 비공개 설정을 덮어쓰지 않는다', () => {
    const student = { id: hana.id, name: 'Hana', displayFlag: 'JP', updatedAt: '2026-01-01' };
    const latest = () => ken.events.filter(event => event.kind === 'member' && event.member.id === hana.id).at(-1).member;
    room.syncProfile(student);
    assert.equal(latest().displayFlag, 'JP');
    room.syncProfile({ ...student, displayFlag: 'hidden', updatedAt: '2026-01-02' });
    room.syncProfile(student);
    assert.equal(latest().displayFlag, 'hidden');
    assert.equal('country' in latest(), false);
  });
  await t.test('이전 여덟 부위 착장의 저장값과 장착 요청에 새 기본 표정과 모자를 채운다', async () => {
    const existing = { ...modelLook('hana'), hairColor: 'auburn', top: 'mint', accessory: 'glasses' };
    const { face, hat, ...legacy } = existing;
    const oldStudent = randomUUID();
    await db.equip(oldStudent, legacy);
    assert.deepEqual(await db.appearance(oldStudent), existing);
    assert.equal((await hana.act({ kind: 'equip', look: legacy })).status, 200);
    assert.deepEqual(await db.appearance(hana.id), existing);
    assert.equal((await hana.act({ kind: 'equip', look: { ...legacy, hat: 'unknown' } })).status, 400);
    assert.equal((await hana.act({ kind: 'equip', look: { ...legacy, extra: true } })).status, 400);
  });
  await t.test('두 학생 및 추가 탭을 계정당 한 번 표시하고 이전 연결의 퇴장은 무시한다', async () => {
    assert.equal(ken.events[0].members.length, 2);
    assert.notEqual(ken.events[0].members[0].x, ken.events[0].members[1].x);
    const sameTab = await connect(room, ken.id, ken.client);
    room.leave(ken.id, ken.client, ken.session);
    assert.equal((await ken.act({ kind: 'leave' })).status, 200);
    assert.equal(room.active(ken.id, ken.client, sameTab.session), true);
    Object.assign(ken, sameTab);
    const extra = await connect(room, hana.id);
    assert.equal(extra.events[0].members.length, 2);
    room.leave(extra.id, extra.client, extra.session);
    assert.equal(room.active(hana.id, hana.client, hana.session), true);
  });
  await t.test('메시지 재전송 두 건은 같은 DB ID와 한 번의 방송을 만든다', async () => {
    const action = { kind: 'message', nonce, text: '  같이   카페에 갈까요?  ' };
    const [first, second] = await Promise.all([hana.act(action), hana.act(action)]);
    assert.equal(first.message.id, second.message.id);
    assert.equal(first.message.text, '같이 카페에 갈까요?');
    assert.equal(ken.events.filter(e => e.kind === 'message').length, 1);
    assert.equal((await db.history()).length, 1);
  });
  await t.test('정해진 부위만 장착하고, 장착·이동·인사가 가입한 학생에게 전달된다', async () => {
    assert.equal((await hana.act({ kind: 'equip', look: { ...look, top: 'unknown' } })).status, 400);
    assert.equal((await hana.act({ kind: 'equip', look })).status, 200);
    const pose = { x: 820, y: 812, facing: 'right', motion: 'bow' };
    assert.equal((await hana.act({ kind: 'pose', sequence: 3, pose })).status, 200);
    await hana.act({ kind: 'pose', sequence: 2, pose: { ...pose, x: 810 } });
    assert.equal((await hana.act({ kind: 'pose', sequence: 4, pose: { ...pose, x: FOUNTAIN.x, y: FOUNTAIN.y } })).status, 400);
    const last = ken.events.filter(e => e.kind === 'member' && e.member.id === hana.id).at(-1).member;
    assert.equal(last.motion, 'bow');
    assert.equal(last.x, 820);
    assert.deepEqual(last.look, look);
    assert.equal((await hana.act({ kind: 'pose', sequence: 4, pose: { ...pose, motion: 'run', x: 835 } })).status, 200);
    const running = ken.events.filter(e => e.kind === 'member' && e.member.id === hana.id).at(-1).member;
    assert.deepEqual([running.x, running.motion], [835, 'run']);
    assert.equal((await room.act(ken.id, hana.client, hana.session, { kind: 'heartbeat' })).status, 409);
  });
  await t.test('앉은 학생의 자세가 새로 들어온 친구에게 보이고 다시 일어날 수 있다', async () => {
    const seat = { x: 820, y: 812, facing: 'front', motion: 'sit' };
    assert.equal((await hana.act({ kind: 'pose', sequence: 5, pose: seat })).status, 200);
    const guest = await connect(room);
    const seated = guest.events[0].members.find(student => student.id === hana.id);
    assert.equal(seated.motion, 'sit');
    assert.deepEqual(seated.look, look);
    await hana.act({ kind: 'pose', sequence: 6, pose: { ...seat, motion: 'idle' } });
    const standing = guest.events.filter(e => e.kind === 'member' && e.member.id === hana.id).at(-1).member;
    assert.deepEqual([standing.x, standing.y, standing.motion], [seat.x, seat.y, 'idle']);
    room.leave(guest.id, guest.client, guest.session);
  });
  await t.test('서버와 DB를 다시 열어도 착장과 채팅을 복원하고 중복 요청을 식별한다', async () => {
    await db.close();
    db = await openPlazaDatabase(directory);
    room = await openPlazaRoom(db);
    const reopened = await connect(room, hana.id);
    const snapshot = reopened.events[0];
    assert.deepEqual(snapshot.members[0].look, look);
    assert.equal(snapshot.messages.length, 1);
    const repeat = await reopened.act({ kind: 'message', nonce, text: '같이 카페에 갈까요?' });
    assert.equal(repeat.message.id, snapshot.messages[0].id);
    assert.equal(reopened.events.filter(e => e.kind === 'message').length, 0);
  });
  await t.test('마지막 빈자리에 동시 입장해도 20명만 수용하고 퇴장 후 다시 입장한다', async () => {
    const entrants = await Promise.all(Array.from({ length: PLAZA_CAPACITY }, () => connect(room)));
    const accepted = entrants.filter(peer => peer.session), denied = entrants.filter(peer => !peer.session);
    assert.equal(accepted.length, PLAZA_CAPACITY - 1);
    assert.equal(denied.length, 1);
    assert.equal(denied[0].events[0].kind, 'full');
    room.leave(accepted[0].id, accepted[0].client, accepted[0].session);
    assert.equal((await connect(room, denied[0].id)).events[0].members.length, PLAZA_CAPACITY);
  });
});
