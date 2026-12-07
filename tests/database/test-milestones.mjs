// Mốc đo cho bản thử (20261207000000_milestones): one row per device and milestone, fixed list, service role only.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createDatabase, uid } from './harness.mjs';

const h = await createDatabase();
const { db, value } = h;
const alice = uid(1);
const log = (device, event, user = null) => value('select public.log_milestone($1::uuid,$2,$3::uuid)', [device, event, user]);
const rows = device => db.query('select event, user_id from private.milestones where device_id=$1 order by event', [device]).then(r => r.rows);

try {
  await h.addUser(alice, { email: 'alice@example.test' });
  const phone = randomUUID();

  assert.equal(await log(phone, 'first_open'), true);
  assert.equal(await log(phone, 'first_open'), true, 'A repeat is accepted and writes nothing new');
  assert.equal((await rows(phone)).length, 1);
  assert.equal(await log(phone, 'made_up'), false, 'Only the fixed list');
  assert.equal(await log(null, 'first_open'), false);
  // 20261208000000_milestone_pwa_installed adds one milestone to the list (function and table check).
  assert.equal(await log(phone, 'pwa_installed'), true);
  assert.equal((await rows(phone)).length, 2);
  await assert.rejects(db.query("insert into private.milestones(device_id, event) values ($1, 'made_up')", [phone]), /check/);
  await db.query("delete from private.milestones where device_id=$1 and event='pwa_installed'", [phone]);
  assert.equal(await value("select prosecdef from pg_proc where proname='log_milestone'"), true);
  assert.deepEqual(await value("select proconfig from pg_proc where proname='log_milestone'"), ['search_path=""']);

  // Signing in later links the device's earlier rows' account only when it was unknown.
  await log(phone, 'signed_in', alice);
  await log(phone, 'first_open', alice);
  assert.deepEqual((await rows(phone)).map(r => [r.event, r.user_id]), [['first_open', alice], ['signed_in', alice]]);
  await log(phone, 'signed_in', null);
  assert.equal((await rows(phone)).find(r => r.event === 'signed_in').user_id, alice, 'A later anonymous call keeps the link');

  // An unknown account id is dropped, not stored.
  const laptop = randomUUID();
  await log(laptop, 'first_open', uid(9));
  assert.equal((await rows(laptop))[0].user_id, null);

  // Deleting the account keeps the anonymous count.
  await db.query('delete from auth.users where id=$1', [alice]);
  assert.equal((await rows(phone)).length, 2);
  assert.ok((await rows(phone)).every(r => r.user_id === null));

  // Funnel view counts devices per milestone by first-open week.
  const funnel = (await db.query("select event, devices from private.milestone_funnel order by event")).rows;
  assert.deepEqual(funnel, [{ event: 'first_open', devices: 2 }, { event: 'signed_in', devices: 1 }]);

  // Daily cap.
  await db.query("insert into private.milestones(device_id, event) select gen_random_uuid(), 'first_open' from generate_series(1, 50000)");
  assert.equal(await log(randomUUID(), 'first_open'), false, 'Past 50,000 rows a day nothing more is stored');

  // Browser roles get nothing.
  for (const role of ['anon', 'authenticated']) {
    assert.equal(await value(`select has_function_privilege('${role}','public.log_milestone(uuid,text,uuid)','execute')`), false);
    assert.equal(await value(`select has_table_privilege('${role}','private.milestones','select')`), false);
  }
  assert.equal(await value("select has_function_privilege('service_role','public.log_milestone(uuid,text,uuid)','execute')"), true);
  console.log('milestones: ok');
} finally {
  await db.close();
}
