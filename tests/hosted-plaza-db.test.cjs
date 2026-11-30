const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createTestDb, asUser } = require('./helpers/local-db.cjs');
const { walkable } = require('../src/lib/campus/plaza-map.ts');

test('hosted plaza persists authenticated presence, ordered movement, chat and wardrobe across clients', async () => {
  const db = await createTestDb();
  const a = randomUUID(), b = randomUUID(), teacher = randomUUID();
  const aClient = randomUUID(), secondTab = randomUUID(), bClient = randomUUID();
  async function rpc(id, client, session, body) {
    await asUser(db,id);
    return (await db.query('select public.campus_plaza($1,$2,$3) as r', [client,session,body])).rows[0].r;
  }
  async function addUser(id, role = 'student') {
    await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)',
      [id,id+'@qa.invalid',{role, name:role+' '+id.slice(0,4)}]);
  }
  try {
    await addUser(a); await addUser(b); await addUser(teacher,'teacher');
    await db.exec('set role anon');
    await assert.rejects(rpc(a,aClient,null,{kind:'join'}),/permission denied/);
    await db.exec('set role authenticated');
    assert.equal((await rpc(teacher,bClient,null,{kind:'join'})).status,403);
    assert.equal((await rpc(a,aClient,null,{kind:'join',expectedOwner:b})).status,403);
    const sa = await rpc(a,aClient,null,{kind:'join',name:'forged',studentId:b});
    assert.equal(sa.status,200);
    assert.equal(sa.members[0].id,a);
    assert.notEqual(sa.members[0].name,'forged');
    assert.ok(sa.members[0].look.model);
    const sb = await rpc(b,bClient,null,{kind:'join'});
    assert.equal(sb.members.length,2);
    assert.notEqual(sb.members.find(m=>m.id===a).x,sb.members.find(m=>m.id===b).x);
    assert.equal((await rpc(b,aClient,sa.session,{kind:'heartbeat'})).status,409);
    await assert.rejects(db.query('select session_id from public.campus_plaza_sessions'),/permission denied/);
    await assert.rejects(db.query('delete from public.campus_plaza_members'),/permission denied/);
    const tab = await rpc(a,secondTab,null,{kind:'join'});
    const renewed = await rpc(a,aClient,null,{kind:'join'});
    assert.notEqual(renewed.session,sa.session);
    assert.equal((await rpc(a,aClient,sa.session,{kind:'heartbeat'})).status,409);
    assert.equal((await rpc(a,aClient,sa.session,{kind:'leave'})).status,200);
    const useA = body=>rpc(a,aClient,renewed.session,body);
    const useB = body=>rpc(b,bClient,sb.session,body);
    const pose = {x:755,y:814,facing:'left',motion:'wave'};
    assert.equal((await useA({kind:'pose',sequence:5,pose})).status,200);
    assert.equal((await useA({kind:'pose',sequence:4,pose:{...pose,x:760}})).status,200);
    assert.equal((await useA({kind:'pose',sequence:6,pose:{...pose,x:666,y:666}})).status,400);
    const seen = (await useB({kind:'snapshot'})).members.find(m=>m.id===a);
    assert.equal(seen.x,755); assert.equal(seen.facing,'left');
    const chat = {kind:'message',text:'  hi   friend  ',nonce:randomUUID(),name:'forged',studentId:b};
    const ack = await useA(chat);
    assert.equal(ack.status,200);
    assert.equal(ack.message.text,'hi friend'); assert.equal(ack.message.studentId,a);
    assert.deepEqual((await rpc(a,secondTab,tab.session,chat)).message,ack.message);
    assert.deepEqual((await useB({kind:'snapshot'})).messages,[ack.message]);
    assert.deepEqual((await useB({kind:'snapshot',after:ack.message.id})).messages,[]);
    assert.equal((await useA({kind:'message',text:'😀'.repeat(241),nonce:randomUUID()})).status,400);
    assert.equal((await useB({kind:'snapshot',after:'x'})).status,400);
    await asUser(db,a);
    await db.query("select public.save_student_flag('country','JP')");
    assert.equal((await useB({kind:'snapshot'})).members.find(m=>m.id===a).displayFlag,'JP');
    const custom = {...sa.members[0].look, hat:'none'};
    assert.equal((await useA({kind:'equip',look:custom})).status,200);
    assert.deepEqual((await useB({kind:'snapshot'})).members.find(m=>m.id===a).look,custom);
    assert.equal((await useA({kind:'equip',instanceId:randomUUID(),look:custom})).status,409);
    await rpc(a,secondTab,tab.session,{kind:'leave'});
    assert.equal((await useB({kind:'snapshot'})).members.length,2);
    for (let i=0;i<9;i++) assert.equal((await useA({...chat,nonce:randomUUID()})).status,200);
    assert.equal((await useA({...chat,nonce:randomUUID()})).status,429);
    assert.deepEqual((await useA(chat)).message,ack.message);
    await db.exec('reset role');
    await db.query("update public.campus_plaza_sessions set seen_at=now()-interval '76 seconds' where student_id=$1",[a]);
    await db.exec('set role authenticated');
    assert.equal((await useA({kind:'snapshot'})).status,409);
    assert.deepEqual((await useB({kind:'snapshot'})).members.map(m=>m.id),[b]);
    assert.equal((await useB({kind:'leave'})).status,200);
    const back = await rpc(a,aClient,null,{kind:'join'});
    assert.equal(back.members.length,1); assert.equal(back.messages.length,10);
    await db.exec('reset role');
    const seenAt = async () => (await db.query('select seen_at::text as t from public.campus_plaza_sessions where student_id=$1 and client_id=$2',[a,aClient])).rows[0].t;
    const joinedAt=await seenAt();
    await rpc(a,aClient,back.session,{kind:'snapshot'});
    assert.equal(await seenAt(),joinedAt);
    await db.query("update public.campus_plaza_sessions set seen_at=now()-interval '20 seconds' where student_id=$1",[a]);
    const overdue=await seenAt();
    await rpc(a,aClient,back.session,{kind:'snapshot'});
    assert.notEqual(await seenAt(),overdue);
    await db.query("update public.campus_plaza_messages set sent_at=now()-interval '25 hours'");
    await db.query(`insert into public.campus_plaza_messages(student_id,nonce,name,body,sent_at)
      select $1,gen_random_uuid(),'old user','recent '||n,now()-interval '1 minute' from generate_series(1,513) n`,[b]);
    assert.equal((await rpc(a,aClient,back.session,{...chat,nonce:randomUUID()})).status,200);
    assert.equal((await db.query('select count(*)::int as n from public.campus_plaza_messages')).rows[0].n,512);
    assert.equal((await db.query("select count(*)::int as n from public.campus_plaza_messages where sent_at < now()-interval '24 hours'")).rows[0].n,0);
    const history=(await rpc(a,aClient,back.session,{kind:'snapshot'})).messages;
    assert.equal(history.length,80);
    assert.deepEqual((await rpc(a,aClient,back.session,{kind:'snapshot',after:history[78].id})).messages,[history[79]]);
    // Compare both implementations on the actual plaza, including building and ellipse boundaries.
    const grid = await db.query('select x,y,public.campus_plaza_walkable(x,y) as ok from generate_series(0,1536,37) x cross join generate_series(0,1024,34) y');
    for (const p of grid.rows) assert.equal(p.ok,walkable(p),JSON.stringify(p));
    const people = Array.from({length:20},()=>randomUUID());
    for (const id of people) await addUser(id);
    await db.exec('set role authenticated');
    for (const id of people.slice(0,19)) assert.equal((await rpc(id,randomUUID(),null,{kind:'join'})).status,200);
    assert.deepEqual(await rpc(people[19],randomUUID(),null,{kind:'join'}),{status:409,kind:'full'});
    for(let i=1;i<8;i++) assert.equal((await rpc(a,randomUUID(),null,{kind:'join'})).status,200);
    assert.equal((await rpc(a,randomUUID(),null,{kind:'join'})).status,429);
    assert.equal((await rpc(a,aClient,null,{kind:'join'})).members.length,20);
  } finally { await db.close(); }
});
