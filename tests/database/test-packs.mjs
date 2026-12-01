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
const refund = (user, request, give = true) => value('select public.refund_ai_request($1::uuid,$2::uuid,$3)', [user, request, give]);
const ensure = (user, identity) => value('select public.ensure_ai_packs($1::uuid,$2)', [user, identity]);
const idA = 'c'.repeat(64), idB = 'd'.repeat(64);
const usage = (user, limit = 2) => value('select public.get_ai_usage($1::uuid,false,$2)', [user, limit]);
const monthUsed = user => value("select coalesce(sum(used),0)::int from public.ai_usage_counters where user_id=$1", [user]);
const packs = user => db.query('select kind, uses_total, uses_used from private.ai_use_packs where user_id=$1 order by id', [user]).then(r => r.rows);

try {
  await h.addUser(alice, { email: 'alice@example.test' });
  await h.addUser(bob, { email: 'bob@example.test' });
  await h.addUser(guest, { anonymous: true });
  await h.addUser(carol, { email: 'carol@example.test' });

  // Welcome: 3 uses once (20261202000000_welcome_three_uses) per Google identity, made by ensure_ai_packs; usage reads and reservations make none.
  assert.equal((await usage(alice)).packRemaining, 0);
  assert.deepEqual(await ensure(alice, null), { uses: 0, expiresAt: null }, 'No identity, no welcome');
  assert.equal((await ensure(alice, idA)).uses, 3);
  await ensure(bob, idB);
  const first = await usage(alice);
  assert.equal(first.remaining, 5);
  assert.equal(first.monthRemaining, 2);
  assert.equal(first.packRemaining, 3);
  assert.ok(Date.parse(first.packExpiresAt) > Date.now() + 59 * 86400e3);
  await ensure(alice, idA);
  assert.equal((await packs(alice)).length, 1, 'One welcome pack per identity');
  assert.deepEqual(await ensure(guest, idB), { uses: 0, expiresAt: null }, 'Never for guests');
  assert.equal(await value('select count(*)::int from private.ai_use_packs where user_id=$1', [guest]), 0);

  // Monthly free uses go first, then the pack that expires soonest.
  assert.equal((await reserve(alice, randomUUID())).monthRemaining, 1);
  assert.equal((await reserve(alice, randomUUID())).monthRemaining, 0);
  await db.query("insert into private.ai_use_packs(user_id,kind,uses_total,expires_at) values($1,'exam',75,now()+interval '90 days'),($1,'trial',1,now()+interval '1 day')", [alice]);
  const fromTrial = await reserve(alice, randomUUID());
  assert.equal(fromTrial.allowed, true);
  assert.equal(fromTrial.remaining, 78, '0 free + 3 welcome + 75 exam left');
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

  // Deleting the account keeps its packs with the identity; a new account gets them back, never a second welcome.
  await ensure(bob, idB); // every AI request links the account's packs to its identity
  const before = await packs(bob);
  await db.query('delete from auth.users where id=$1', [bob]);
  assert.ok(await value('select count(*)::int from private.identity_packs where identity_hash=$1', [idB]) >= 2);
  const reborn = '33333333-3333-4333-8333-000000000003';
  await h.addUser(reborn, { email: 'bob@example.test' });
  const restored = await ensure(reborn, idB);
  assert.equal(restored.uses, before.reduce((sum, pack) => sum + pack.uses_total - pack.uses_used, 0) - 0);
  assert.deepEqual((await packs(reborn)).filter(pack => pack.kind === 'welcome').length, 1, 'The old welcome pack, not a new one');
  assert.equal(await value('select count(*)::int from private.identity_packs where identity_hash=$1', [idB]), 0);
  await ensure(reborn, idB);
  assert.equal((await packs(reborn)).length, before.length, 'Restoring twice adds nothing');

  // A learner-caused failure is only marked: no refund, but it no longer blocks refunding the rest of the batch.
  await db.exec('truncate public.ai_requests, public.ai_usage_counters, public.ai_batches');
  const mixed = randomUUID(), mine = randomUUID(), ours = randomUUID();
  await reserveBatch(reborn, mine, mixed, 5); await reserveBatch(reborn, ours, mixed, 5);
  assert.deepEqual(await refund(reborn, mine, false), { refunded: false });
  assert.deepEqual(await refund(reborn, ours), { refunded: true });
  assert.equal(await monthUsed(reborn), 0);

  // A batch id reused after it expired: the old successful reading no longer blocks the new batch's refund.
  const reused = randomUUID(), oldOk = randomUUID(), fresh = randomUUID();
  await reserveBatch(reborn, oldOk, reused, 5);
  await db.query("update public.ai_requests set created_at=now()-interval '2 hours' where request_id=$1", [oldOk]);
  await db.query("update public.ai_batches set created_at=now()-interval '2 hours' where batch_id=$1", [reused]);
  await reserveBatch(reborn, fresh, reused, 5);
  assert.deepEqual(await refund(reborn, fresh), { refunded: true });

  // Browser roles cannot read packs or call the new functions.
  for (const role of ['anon', 'authenticated']) {
    await assert.rejects(h.asRole(role, tx => tx.query('select * from private.ai_use_packs')), /permission denied/);
    await assert.rejects(h.asRole(role, tx => tx.query('select public.refund_ai_request($1::uuid,$2::uuid,true)', [alice, randomUUID()])), /permission denied/);
    await assert.rejects(h.asRole(role, tx => tx.query('select public.ensure_ai_packs($1::uuid,null)', [alice])), /permission denied/);
  }
  await assert.rejects(h.asRole('service_role', tx => tx.query("select private.grant_ai_pack('SOC-11111111','exam')")), /permission denied/);
  console.log('Use packs, welcome once per identity, packs kept across account re-creation, refunds (batches, mark-only, reused ids) and the owner grant tool passed.');
} finally {
  await db.close();
}
