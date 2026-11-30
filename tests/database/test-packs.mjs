// Use packs (welcome, trial, Gói Tháng, Gói Ôn thi) and refunds of failed AI requests (20261201000000_ai_use_packs).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createDatabase, uid } from './harness.mjs';

const h = await createDatabase();
const { db, value } = h;
const alice = uid(1), bob = '22222222-2222-4222-8222-000000000002', guest = uid(3), carol = uid(4);
const hash = 'a'.repeat(64), ip = 'b'.repeat(64);
const reserve = (user, request, limit = 2) => value(
  'select public.reserve_ai_request($1::uuid,false,$2::uuid,$3,$4,$5,100,100,100)', [user, request, hash, ip, limit]);
const reserveBatch = (user, request, batch, limit = 2) => value(
  'select public.reserve_ai_batch_request($1::uuid,false,$2::uuid,$3::uuid,$4,$5,$6,100,100,100,4,3600)', [user, request, batch, hash, ip, limit]);
const refund = (user, request) => value('select public.refund_ai_request($1::uuid,$2::uuid)', [user, request]);
const usage = (user, limit = 2) => value('select public.get_ai_usage($1::uuid,false,$2)', [user, limit]);
const monthUsed = user => value("select coalesce(sum(used),0)::int from public.ai_usage_counters where user_id=$1", [user]);
const packs = user => db.query('select kind, uses_total, uses_used from private.ai_use_packs where user_id=$1 order by id', [user]).then(r => r.rows);

try {
  await h.addUser(alice, { email: 'alice@example.test' });
  await h.addUser(bob, { email: 'bob@example.test' });
  await h.addUser(guest, { anonymous: true });
  await h.addUser(carol, { email: 'carol@example.test' });

  // Welcome: 5 uses once per account, made by the first usage read or reservation; never for guests.
  const first = await usage(alice);
  assert.equal(first.remaining, 7);
  assert.equal(first.monthRemaining, 2);
  assert.equal(first.packRemaining, 5);
  assert.ok(Date.parse(first.packExpiresAt) > Date.now() + 59 * 86400e3);
  await usage(alice);
  assert.equal((await packs(alice)).length, 1, 'One welcome pack per account');
  await value('select public.get_ai_usage($1::uuid,true,3)', [guest]);
  assert.equal(await value('select count(*)::int from private.ai_use_packs where user_id=$1', [guest]), 0);

  // Monthly free uses go first, then the pack that expires soonest.
  assert.equal((await reserve(alice, randomUUID())).monthRemaining, 1);
  assert.equal((await reserve(alice, randomUUID())).monthRemaining, 0);
  await db.query("insert into private.ai_use_packs(user_id,kind,uses_total,expires_at) values($1,'exam',75,now()+interval '90 days'),($1,'trial',1,now()+interval '1 day')", [alice]);
  const fromTrial = await reserve(alice, randomUUID());
  assert.equal(fromTrial.allowed, true);
  assert.equal(fromTrial.remaining, 80, '0 free + 5 welcome + 75 exam left');
  assert.deepEqual((await packs(alice)).map(p => p.uses_used), [0, 0, 1], 'The trial pack expiring tomorrow is used first');
  assert.equal(await monthUsed(alice), 2, 'A pack use leaves the monthly counter alone');
  await db.query("update private.ai_use_packs set expires_at=now()-interval '1 minute' where user_id=$1 and kind='welcome'", [alice]);
  assert.equal((await usage(alice)).packRemaining, 75, 'Expired packs no longer count');

  // A guest never draws from packs.
  for (let n = 0; n < 3; n++) await value('select public.reserve_ai_request($1::uuid,true,$2::uuid,$3,$4,1,100,100,100)', [guest, randomUUID(), hash, ip]);
  assert.equal(await value('select count(*)::int from public.ai_requests where user_id=$1', [guest]), 1);

  // Refund: a single failed request gives its use back once, within 30 minutes.
  const r1 = randomUUID();
  await reserve(bob, r1);
  assert.equal(await monthUsed(bob), 1);
  assert.deepEqual(await refund(bob, r1), { refunded: true });
  assert.equal(await monthUsed(bob), 0);
  assert.deepEqual(await refund(bob, r1), { refunded: false }, 'Never twice');
  assert.equal((await reserve(bob, r1)).code, 'duplicate', 'The refunded request id stays used');
  assert.deepEqual(await refund(alice, r1), { refunded: false }, 'Only the owner');
  const old = randomUUID();
  await reserve(bob, old);
  await db.query("update public.ai_requests set created_at=now()-interval '31 minutes' where request_id=$1", [old]);
  assert.deepEqual(await refund(bob, old), { refunded: false }, 'Too late');
  await db.exec('truncate public.ai_requests, public.ai_usage_counters, public.ai_batches');

  // A pack use is given back to the same pack.
  await db.query("update private.ai_use_packs set uses_used=uses_total where user_id=$1 and kind='welcome'", [bob]);
  await db.query("insert into private.ai_use_packs(user_id,kind,uses_total,expires_at) values($1,'month',30,now()+interval '30 days')", [bob]);
  await reserve(bob, randomUUID()); await reserve(bob, randomUUID());
  const fromPack = randomUUID();
  assert.equal((await reserve(bob, fromPack)).packRemaining, 29);
  assert.deepEqual(await refund(bob, fromPack), { refunded: true });
  assert.equal((await usage(bob)).packRemaining, 30);
  await db.exec('truncate public.ai_requests, public.ai_usage_counters, public.ai_batches');

  // Batch: one use; refunded only when every request of the batch failed; a retry pays again.
  const batch = randomUUID(), a = randomUUID(), b = randomUUID();
  await reserveBatch(bob, a, batch, 5); await reserveBatch(bob, b, batch, 5);
  assert.equal(await monthUsed(bob), 1);
  assert.deepEqual(await refund(bob, a), { refunded: false }, 'The other group is still running');
  assert.deepEqual(await refund(bob, b), { refunded: true }, 'Both groups failed');
  assert.equal(await monthUsed(bob), 0);
  const retry = randomUUID();
  assert.equal((await reserveBatch(bob, retry, batch, 5)).allowed, true);
  assert.equal(await monthUsed(bob), 1, 'A retry after a refund is charged once');
  await reserveBatch(bob, randomUUID(), batch, 5);
  assert.equal(await monthUsed(bob), 1, 'Its later groups are free again');
  const okBatch = randomUUID(), good = randomUUID(), bad = randomUUID();
  await reserveBatch(bob, good, okBatch, 5); await reserveBatch(bob, bad, okBatch, 5);
  await db.query('update public.ai_requests set failed_at=null where request_id=$1', [good]);
  assert.deepEqual(await refund(bob, bad), { refunded: false }, 'One group worked: the use stays');
  assert.equal(await monthUsed(bob), 2);

  // Owner tool: grant by the code the learner sends.
  const code = 'SOC-' + bob.slice(0, 8).toUpperCase();
  const granted = await value('select private.grant_ai_pack($1,$2)', [code, 'exam']);
  assert.equal(granted.uses, 75);
  assert.equal(granted.user, bob);
  assert.equal((await value('select private.grant_ai_pack($1,$2,$3,$4,$5)', [' soc-' + bob.slice(0, 8), 'trial', 7, 10, 'Threads'])).uses, 7);
  await assert.rejects(value('select private.grant_ai_pack($1,$2)', ['SOC-1234', 'exam']), /SOC-XXXXXXXX/);
  await assert.rejects(value('select private.grant_ai_pack($1,$2)', [code, 'gold']), /Gói không hợp lệ/);
  await assert.rejects(value('select private.grant_ai_pack($1,$2)', ['SOC-11111111', 'exam']), /khớp 2 tài khoản/,
    'An ambiguous code grants nothing');

  // Browser roles cannot read packs or call the new functions.
  for (const role of ['anon', 'authenticated']) {
    await assert.rejects(h.asRole(role, tx => tx.query('select * from private.ai_use_packs')), /permission denied/);
    await assert.rejects(h.asRole(role, tx => tx.query('select public.refund_ai_request($1::uuid,$2::uuid)', [bob, randomUUID()])), /permission denied/);
  }
  await assert.rejects(h.asRole('service_role', tx => tx.query("select private.grant_ai_pack('SOC-11111111','exam')")), /permission denied/);
  console.log('Use packs, welcome uses, refunds of failed requests and batches, and the owner grant tool passed.');
} finally {
  await db.close();
}
