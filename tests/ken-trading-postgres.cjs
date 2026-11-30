// Run on the disposable, migrated local PostgreSQL development database.
// KEN_PG_URL selects the local QA cluster. --init applies the development
// authentication fixture and the project's migrations to a fresh test cluster.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

async function main() {
  const url = new URL(process.env.KEN_PG_URL);
  assert.ok(
    ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname),
    'A loopback test database is required',
  );
  const clients = [];
  async function connect() {
    const c = new Client({
      connectionString: url.href,
      statement_timeout: 15000,
      application_name: 'ken-trading-verification',
    });
    await c.connect();
    clients.push(c);
    return c;
  }
  const admin = await connect();
  const report = {};
  const query = async (c, sql, params = []) => (await c.query(sql, params)).rows;
  const one = async (c, sql, params = []) => (await query(c, sql, params))[0];
  const rpc = async (c, action, target, key = randomUUID(), price = null) =>
    (await one(c, 'select public.avatar_trade($1,$2,$3,$4) as value', [action, target, key, price])).value;
  const outfit = async (c) => (await one(c, 'select public.student_wardrobe() as value')).value;
  const equip = (c, id, look) =>
    c.query('select public.equip_student_avatar($1,$2::jsonb)', [id, JSON.stringify(look)]);
  const official = (c) => rpc(c, 'official', 'ken-picnic-v2');
  const failWith = (code) => (e) => e?.code === code;
  const userIds = [];
  async function signIn(c, id) {
    await c.query('set role authenticated');
    await c.query(
      "select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role','authenticated',false)",
      [id],
    );
  }
  async function student(label) {
    const id = randomUUID();
    await admin.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3::jsonb)', [
      id,
      id + '@ken-qa.invalid',
      JSON.stringify({ name: label, role: 'student' }),
    ]);
    const c = await connect();
    await signIn(c, id);
    assert.equal((await outfit(c)).balance, 250);
    userIds.push(id);
    return { id, c };
  }
  async function list(c) {
    const item = await official(c);
    const listing = await rpc(c, 'list', item.instanceId, randomUUID(), 120);
    return { id: item.instanceId, listing: listing.listingId };
  }
  async function snapshot(ids) {
    const parts = [
      ['wallets', 'select * from campus_wallets where student_id=any($1) order by student_id'],
      ['ledger', 'select * from campus_coin_ledger where student_id=any($1) order by id'],
      ['instances', 'select * from avatar_instances where owner_id=any($1) order by id'],
      ['listings', 'select * from avatar_listings where seller_id=any($1) order by id'],
      ['receipts', 'select * from avatar_receipts where buyer_id=any($1) order by id'],
      [
        'requests',
        'select * from avatar_trade_requests where student_id=any($1) order by student_id,request_id',
      ],
      [
        'equipped',
        'select user_id,equipped_avatar_id,campus_appearance,avatar_updated_at from account_preferences where user_id=any($1) order by user_id',
      ],
      ['inventory', 'select * from avatar_inventory where student_id=any($1) order by student_id,slot,value'],
    ];
    const data = {};
    for (const [key, sql] of parts) data[key] = await query(admin, sql, [ids]);
    return data;
  }
  async function blockedTogether(lockSql, lockId, sessions, operations) {
    const pids = await Promise.all(
      sessions.map(async (c) => (await one(c, 'select pg_backend_pid() pid')).pid),
    );
    assert.equal(new Set(pids).size, 2);
    const gate = await connect();
    await gate.query('begin');
    await gate.query(lockSql, [lockId]);
    const pending = [];
    let locked = 0;
    try {
      // Queue the two real sessions in the requested order. Both SQL requests
      // must be waiting simultaneously before the third session releases its lock.
      for (let index = 0; index < operations.length; index++) {
        pending.push(Promise.allSettled([operations[index]()]));
        for (let attempt = 0; attempt < 160; attempt++) {
          const row = await one(admin,
            "select count(*)::int n from pg_stat_activity where pid=any($1) and wait_event_type='Lock'",
            [pids.slice(0, index + 1)]);
          locked = row.n;
          if (locked === index + 1) break;
          await new Promise((r) => setTimeout(r, 25));
        }
        assert.equal(locked,index + 1,'The requested sessions entered the lock queue in order');
      }
    } finally {
      await gate.query('commit');
    }
    const results = (await Promise.all(pending)).flat();
    assert.equal(
      locked,
      2,
      'Both independent sessions must actually be waiting on database locks before release',
    );
    return { pids, results };
  }
  const lockListing = 'select id from avatar_listings where id=$1 for update';
  const ledgerForReceipt = (id) =>
    query(
      admin,
      'select student_id,delta::int,balance_after::int,reason from campus_coin_ledger where operation_id=$1 order by delta',
      [id],
    );
  async function receiptCount(id) {
    return (await one(admin, 'select count(*)::int n from avatar_receipts where listing_id=$1', [id])).n;
  }
  async function rollbackReceipt(buyer, listing) {
    // This connection owns the temporary DDL and rolls it back together with
    // the deliberately failed transaction. No trigger survives the test.
    const c = await connect();
    await c.query('begin');
    try {
      await c.query(`create function public.ken_qa_receipt_fault() returns trigger language plpgsql as $$
        begin
          if new.kind='resale' then
            if (select count(*) from public.campus_coin_ledger where operation_id=new.id) <> 2 or
              not exists(select 1 from public.avatar_instances where id=new.instance_id and owner_id=new.buyer_id and not listed) or
              not exists(select 1 from public.avatar_listings where id=new.listing_id and status='sold') then
              raise exception 'Injected at wrong point';
            end if;
            raise exception 'QA receipt failure after both ledger postings and title transfer' using errcode='P0459';
          end if;
          return new;
        end $$`);
      await c.query(
        'create trigger ken_qa_receipt_fault before insert on public.avatar_receipts for each row execute function public.ken_qa_receipt_fault()',
      );
      await signIn(c, buyer.id);
      await assert.rejects(rpc(c, 'buy', listing), failWith('P0459'));
    } finally {
      await c.query('rollback');
    }
  }
  try {
    if (process.argv.includes('--init')) {
      const { createTestDb } = require('./helpers/local-db.cjs');
      await createTestDb(undefined, {
        query: (sql, params) => admin.query(sql, params), exec: sql => admin.query(sql), close: async () => {},
      });
    }
    const environment = await one(
      admin,
      'select version() as version,current_database() as database,(select max(name) from fixture_meta.migrations) as migration',
    );
    assert.ok(environment.migration >= '0065_ken_picnic_art_v2.sql');
    report.environment = environment;
    const a = await student('Ken QA A'),
      b = await student('Ken QA B');
    const key = randomUUID();
    const issued = await rpc(a.c, 'official', 'ken-picnic-v2', key);
    assert.deepEqual(await rpc(a.c, 'official', 'ken-picnic-v2', key), issued);
    await assert.rejects(rpc(a.c, 'bag', 'bookbag', key), failWith('22023'));
    const base = (await outfit(a.c)).product.baseLook;
    const personal = { ...base, accessory: 'bookbag' };
    await assert.rejects(equip(a.c, issued.instanceId, personal), failWith('42501'));
    await rpc(a.c, 'bag', 'bookbag');
    await equip(a.c, issued.instanceId, personal);
    const register = await rpc(a.c, 'list', issued.instanceId, randomUUID(), 120);
    await assert.rejects(rpc(a.c, 'list', issued.instanceId, randomUUID(), 120), failWith('42501'));
    assert.equal((await outfit(a.c)).equippedId, null);
    const ids = [a.id, b.id];
    const beforeRollback = await snapshot(ids);
    await rollbackReceipt(b, register.listingId);
    assert.deepEqual(await snapshot(ids), beforeRollback);
    report.injectedFailure = {
      sqlstate: 'P0459',
      stage:
        'both postings, transfer and listing close succeeded inside transaction, receipt insert raised error',
      restored: Object.keys(beforeRollback),
    };
    const before = { A: (await outfit(a.c)).balance, B: (await outfit(b.c)).balance };
    assert.deepEqual(before, { A: 40, B: 250 });
    const buyKey = randomUUID(),
      bought = await rpc(b.c, 'buy', register.listingId, buyKey);
    assert.deepEqual(await rpc(b.c, 'buy', register.listingId, buyKey), bought);
    const sold = await outfit(a.c),
      received = await outfit(b.c);
    const after = { A: sold.balance, B: received.balance };
    assert.deepEqual(after, { A: 160, B: 130 });
    assert.equal(bought.instanceId, issued.instanceId);
    assert.equal(received.equippedId, issued.instanceId);
    assert.deepEqual(received.look, base);
    assert.equal(sold.instances.length, 0);
    assert.ok(sold.items.some((i) => i.slot === 'accessory' && i.value === 'bookbag'));
    assert.ok(!received.items.some((i) => i.slot === 'accessory' && i.value === 'bookbag'));
    const receipts = await receiptCount(register.listingId);
    assert.equal(receipts, 1);
    const ledger = await ledgerForReceipt(bought.receiptId);
    assert.deepEqual(
      ledger.map((r) => [r.student_id, r.delta, r.balance_after]),
      [
        [b.id, -120, 130],
        [a.id, 120, 160],
      ],
    );
    const transferred = await one(admin, 'select owner_id,saved_look from avatar_instances where id=$1', [issued.instanceId]);
    assert.equal(transferred.owner_id, b.id);
    assert.equal(transferred.saved_look, null);
    const snapshotAfter = await snapshot(ids);
    await assert.rejects(equip(a.c, issued.instanceId, personal), failWith('42501'));
    assert.deepEqual(await snapshot(ids), snapshotAfter);
    report.primary = {
      students: { A: a.id, B: b.id },
      before,
      after,
      price: 120,
      fee: 0,
      instanceId: issued.instanceId,
      previousOwner: a.id,
      owner: transferred.owner_id,
      savedPersonalLookAfterTransfer: transferred.saved_look,
      listingId: register.listingId,
      receiptId: bought.receiptId,
      receiptCount: receipts,
      ledger,
      buyerBag: received.look.accessory,
      sellerRetainedPersonalBag: true,
      staleEquipRejected: true,
      retransmissionReturnedOriginal: true,
    };

    const seller = await student('Claims seller'),
      buyerB = await student('Claims B'),
      buyerC = await student('Claims C');
    const sale = await list(seller.c);
    const race = await blockedTogether(
      lockListing,
      sale.listing,
      [buyerB.c, buyerC.c],
      [() => rpc(buyerB.c, 'buy', sale.listing), () => rpc(buyerC.c, 'buy', sale.listing)],
    );
    assert.equal(race.results.filter((r) => r.status === 'fulfilled').length, 1);
    const winner = race.results[0].status === 'fulfilled' ? buyerB : buyerC;
    const loser = winner === buyerB ? buyerC : buyerB;
    assert.equal(race.results.find((r) => r.status === 'rejected').reason.code, 'P0001');
    const winnerLook = await outfit(winner.c),
      loserLook = await outfit(loser.c);
    assert.equal(winnerLook.equippedId, sale.id);
    assert.equal(winnerLook.balance, 130);
    assert.equal(loserLook.balance, 250);
    assert.equal((await outfit(seller.c)).balance, 250);
    assert.equal(loserLook.instances.length, 0);
    assert.equal(await receiptCount(sale.listing), 1);
    report.competingBuyers = {
      backendPids: race.pids,
      winner: winner.id,
      loser: loser.id,
      winningBalance: winnerLook.balance,
      losingBalance: loserLook.balance,
      receipts: 1,
    };

    const cancelSeller = await student('Cancellation seller'),
      interested = await student('Cancellation buyer');
    for (const cancelFirst of [true, false]) {
      const item = await list(cancelSeller.c);
      const ops = [
        () => rpc(cancelSeller.c, 'cancel', item.listing),
        () => rpc(interested.c, 'buy', item.listing),
      ];
      const sessions = [cancelSeller.c, interested.c];
      if (!cancelFirst) {
        ops.reverse();
        sessions.reverse();
      }
      const beforeBalances = [(await outfit(cancelSeller.c)).balance, (await outfit(interested.c)).balance];
      const races = await blockedTogether(lockListing, item.listing, sessions, ops);
      assert.equal(races.results.filter((r) => r.status === 'fulfilled').length, 1);
      assert.equal(races.results.find((r) => r.status === 'rejected').reason.code, 'P0001');
      const listing = await one(admin, 'select status,buyer_id from avatar_listings where id=$1', [
        item.listing,
      ]);
      const didSell = listing.status === 'sold';
      assert.equal(listing.status, cancelFirst ? 'cancelled' : 'sold');
      const owner = await one(admin, 'select owner_id,listed from avatar_instances where id=$1', [item.id]);
      assert.equal(owner.owner_id, didSell ? interested.id : cancelSeller.id);
      assert.equal(owner.listed, false);
      const afterBalances = [(await outfit(cancelSeller.c)).balance, (await outfit(interested.c)).balance];
      assert.deepEqual(
        afterBalances,
        beforeBalances.map((v, i) => v + (didSell ? (i === 0 ? 120 : -120) : 0)),
      );
      assert.equal(await receiptCount(item.listing), didSell ? 1 : 0);
      if (!didSell) await equip(cancelSeller.c, item.id, base);
      (report.buyAndCancel ??= []).push({
        backendPids: races.pids,
        status: listing.status,
        before: beforeBalances,
        after: afterBalances,
        receiptCount: didSell ? 1 : 0,
      });
    }

    const poor = await student('Low balance'),
      expensive = await student('Listing owner');
    await official(poor.c);
    await rpc(poor.c, 'bag', 'bookbag');
    const product = await list(expensive.c);
    const underfunded = await snapshot([poor.id, expensive.id]);
    await assert.rejects(rpc(poor.c, 'buy', product.listing), failWith('P0001'));
    await assert.rejects(official(poor.c), failWith('P0001'));
    assert.deepEqual(await snapshot([poor.id, expensive.id]), underfunded);
    report.insufficientFunds = { balance: 40, price: 120, officialAndResaleRolledBack: true };

    const duplicate = await student('Double click'),
      same = await connect();
    await signIn(same, duplicate.id);
    const doubleKey = randomUUID();
    const twice = await blockedTogether(
      'select student_id from campus_wallets where student_id=$1 for update',
      duplicate.id,
      [duplicate.c, same],
      [
        () => rpc(duplicate.c, 'official', 'ken-picnic-v2', doubleKey),
        () => rpc(same, 'official', 'ken-picnic-v2', doubleKey),
      ],
    );
    assert.ok(twice.results.every((r) => r.status === 'fulfilled'));
    assert.deepEqual(twice.results[0].value, twice.results[1].value);
    const inventory = await outfit(duplicate.c);
    assert.equal(inventory.instances.length, 1);
    assert.equal(inventory.balance, 130);
    assert.notEqual(inventory.instances[0].id, issued.instanceId);
    report.doubleClick = { backendPids: twice.pids, ...twice.results[0].value, instances: 1, balance: 130 };
    const badBalances = await query(
      admin,
      `select w.student_id from campus_wallets w join campus_coin_ledger l using(student_id)
      where w.student_id=any($1) group by w.student_id,w.balance having w.balance<>sum(l.delta)`,
      [userIds],
    );
    assert.deepEqual(badBalances, []);
    report.walletsReconciled = userIds.length;
    const out = path.resolve('docs/campus-evidence/ken-picnic-v2/trading-postgres.json');
    fs.writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await Promise.allSettled(clients.map((c) => c.end()));
  }
}
if (require.main === module)
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
module.exports = { main };
