-- Use packs and refunds (applies on top of 20261130000000_feedback).
--
-- 1 lượt = 1 AI request the account is charged for (one "Gửi Sóc đọc" batch,
-- one results photo, one test review). Free uses reset each month
-- (AI_ACCOUNT_MONTHLY_LIMIT). On top of them, an account can hold packs:
--   welcome  5 uses, 60 days, created automatically once per account
--   month    Gói Tháng: 30 uses, 30 days
--   exam     Gói Ôn thi: 75 uses, 90 days
--   trial    uses the owner gifts by hand ("Thêm lượt thử")
-- A request draws from the monthly free uses first, then from the pack that
-- expires soonest.
--
-- Refunds: when the AI or server fails, the backend calls refund_ai_request.
-- A single request gets its use back at once. A batch gets its one use back
-- only when every request of the batch has failed. The next request of that
-- batch (a retry) is then charged again, so a retry that works costs 1 use.
--
-- The owner grants packs in the SQL editor with the code the learner sends
-- (SOC-XXXXXXXX = the first 8 characters of their account id):
--   select private.grant_ai_pack('SOC-3F9A21C4', 'exam');
--   select private.grant_ai_pack('SOC-3F9A21C4', 'trial', 10, 30, 'Threads 01/12');
--
-- Deploy order: this migration, then the backend. Idempotent.
begin;

create table if not exists private.ai_use_packs (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('welcome', 'trial', 'month', 'exam', 'other')),
  uses_total integer not null check (uses_total between 1 and 10000),
  uses_used integer not null default 0 check (uses_used >= 0),
  expires_at timestamptz not null,
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now(),
  check (uses_used <= uses_total)
);
create index if not exists ai_use_packs_user on private.ai_use_packs(user_id, expires_at);
create unique index if not exists ai_use_packs_one_welcome on private.ai_use_packs(user_id) where kind = 'welcome';
revoke all on table private.ai_use_packs from public, anon, authenticated, service_role;

-- Which counter or pack paid for each request, and whether it failed.
alter table public.ai_requests add column if not exists batch_id uuid;
alter table public.ai_requests add column if not exists charged_bucket text;
alter table public.ai_requests add column if not exists pack_id bigint references private.ai_use_packs(id) on delete set null;
alter table public.ai_requests add column if not exists failed_at timestamptz;
alter table public.ai_requests add column if not exists refunded_at timestamptz;
-- false after the batch's use was refunded: its next request pays again.
alter table public.ai_batches add column if not exists charged boolean not null default true;

create or replace function private.ensure_welcome_pack(p_user_id uuid)
returns void language sql security definer set search_path = '' as $$
  insert into private.ai_use_packs(user_id, kind, uses_total, expires_at, note)
  select p_user_id, 'welcome', 5, now() + interval '60 days', 'Lượt chào mừng'
  where exists (select 1 from auth.users where id = p_user_id and not is_anonymous)
  on conflict (user_id) where kind = 'welcome' do nothing
$$;

create or replace function private.pack_uses_left(p_user_id uuid)
returns table(uses integer, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(uses_total - uses_used), 0)::integer, min(expires_at)
  from private.ai_use_packs where user_id = p_user_id and expires_at > now() and uses_used < uses_total
$$;

create or replace function private.reserve_ai(p_user_id uuid, p_guest boolean, p_request_id uuid, p_batch_id uuid,
  p_input_hash text, p_ip_hash text, p_user_limit integer, p_day_limit integer, p_minute_limit integer, p_ip_limit integer,
  p_max_chunks integer, p_ttl_seconds integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  quota_now timestamptz := now();
  limits integer[] := array[p_user_limit, p_day_limit, p_minute_limit, p_ip_limit];
  first_pos integer := 1;
  batch_chunks integer;
  batch_started timestamptz;
  batch_charged boolean;
  counter record;
  blocked boolean := false;
  month_full boolean := false;
  use_pack bigint;
  month_bucket text;
  user_used integer;
  packs record;
begin
  if p_user_id is null or p_request_id is null or p_input_hash !~ '^[a-f0-9]{64}$' or p_ip_hash !~ '^[a-f0-9]{64}$'
     or least(p_user_limit, p_day_limit, p_minute_limit, p_ip_limit) < 0
     or (p_batch_id is not null and (p_max_chunks is null or p_max_chunks not between 1 and 20 or p_ttl_seconds is null or p_ttl_seconds < 1)) then
    raise exception 'Invalid reservation';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id and is_anonymous = p_guest) then raise exception 'Invalid identity'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ai:' || p_user_id::text, 20261120));
  if exists (select 1 from public.ai_requests where user_id = p_user_id and request_id = p_request_id) then
    return jsonb_build_object('allowed', false, 'code', 'duplicate');
  end if;
  if not p_guest then perform private.ensure_welcome_pack(p_user_id); end if;
  if p_batch_id is not null then
    select chunks, created_at, charged into batch_chunks, batch_started, batch_charged
      from public.ai_batches where user_id = p_user_id and batch_id = p_batch_id;
    if found and batch_started < quota_now - make_interval(secs => p_ttl_seconds) then
      delete from public.ai_batches where user_id = p_user_id and batch_id = p_batch_id;
      batch_chunks := null;
    end if;
    if batch_chunks is not null then
      if batch_chunks >= p_max_chunks then return jsonb_build_object('allowed', false, 'code', 'batch_full'); end if;
      -- Only one request of a batch is charged to the account (again after a refund).
      if batch_charged then first_pos := 2; end if;
    end if;
  end if;
  insert into public.ai_usage_counters(bucket, user_id, used, expires_at)
    select b.bucket, case when b.pos = 1 then p_user_id end, 0, b.expires_at
    from private.ai_quota_buckets(p_user_id, p_guest, p_ip_hash, quota_now) b where b.pos >= first_pos order by b.bucket
    on conflict (bucket) do nothing;
  for counter in select b.pos, b.bucket, c.used from private.ai_quota_buckets(p_user_id, p_guest, p_ip_hash, quota_now) b
      join public.ai_usage_counters c on c.bucket = b.bucket where b.pos >= first_pos order by b.bucket for update of c loop
    if counter.pos = 1 then
      month_bucket := counter.bucket;
      if counter.used >= limits[1] then month_full := true; end if;
    elsif counter.used >= limits[counter.pos] then
      blocked := true;
    end if;
  end loop;
  if blocked then return jsonb_build_object('allowed', false, 'code', 'quota'); end if;
  if month_full then
    -- Monthly free uses are gone: draw from the pack that expires soonest.
    if not p_guest then
      select id into use_pack from private.ai_use_packs
        where user_id = p_user_id and expires_at > quota_now and uses_used < uses_total
        order by expires_at, id limit 1 for update;
    end if;
    if use_pack is null then return jsonb_build_object('allowed', false, 'code', 'quota'); end if;
    update private.ai_use_packs set uses_used = uses_used + 1 where id = use_pack;
  end if;
  insert into public.ai_requests(user_id, request_id, input_hash, batch_id, charged_bucket, pack_id)
    values (p_user_id, p_request_id, p_input_hash, p_batch_id,
            case when first_pos = 1 and use_pack is null then month_bucket end, use_pack);
  update public.ai_usage_counters c set used = c.used + 1
    from private.ai_quota_buckets(p_user_id, p_guest, p_ip_hash, quota_now) b
    where c.bucket = b.bucket and b.pos >= first_pos and not (b.pos = 1 and use_pack is not null);
  if p_batch_id is not null then
    insert into public.ai_batches as a(user_id, batch_id) values (p_user_id, p_batch_id)
      on conflict (user_id, batch_id) do update set chunks = a.chunks + 1, charged = true;
  end if;
  select c.used into user_used from private.ai_quota_buckets(p_user_id, p_guest, p_ip_hash, quota_now) b
    join public.ai_usage_counters c on c.bucket = b.bucket where b.pos = 1;
  select * into packs from private.pack_uses_left(p_user_id);
  if p_user_limit is null then
    return jsonb_build_object('allowed', true, 'remaining', null, 'limit', null);
  end if;
  return jsonb_build_object('allowed', true,
    'remaining', greatest(0, p_user_limit - coalesce(user_used, 0)) + coalesce(packs.uses, 0),
    'limit', p_user_limit,
    'monthRemaining', greatest(0, p_user_limit - coalesce(user_used, 0)),
    'packRemaining', coalesce(packs.uses, 0), 'packExpiresAt', packs.expires_at);
end;
$$;

create or replace function public.get_ai_usage(p_user_id uuid, p_guest boolean, p_limit integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare month_used integer; packs record;
begin
  if not p_guest then perform private.ensure_welcome_pack(p_user_id); end if;
  select coalesce(max(c.used), 0) into month_used
    from private.ai_quota_buckets(p_user_id, p_guest, repeat('0', 64), now()) b
    left join public.ai_usage_counters c on c.bucket = b.bucket where b.pos = 1;
  select * into packs from private.pack_uses_left(p_user_id);
  if p_limit is null then return jsonb_build_object('remaining', null, 'limit', null, 'guest', p_guest); end if;
  return jsonb_build_object('remaining', greatest(0, p_limit - month_used) + coalesce(packs.uses, 0), 'limit', p_limit,
    'guest', p_guest, 'monthRemaining', greatest(0, p_limit - month_used),
    'packRemaining', coalesce(packs.uses, 0), 'packExpiresAt', packs.expires_at);
end;
$$;

create or replace function public.refund_ai_request(p_user_id uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.ai_requests%rowtype;
  payer public.ai_requests%rowtype;
begin
  if p_user_id is null or p_request_id is null then raise exception 'Invalid refund'; end if;
  perform pg_advisory_xact_lock(hashtextextended('ai:' || p_user_id::text, 20261120));
  select * into r from public.ai_requests where user_id = p_user_id and request_id = p_request_id for update;
  if not found or r.failed_at is not null or r.created_at < now() - interval '30 minutes' then
    return jsonb_build_object('refunded', false);
  end if;
  update public.ai_requests set failed_at = now() where user_id = p_user_id and request_id = p_request_id;
  if r.batch_id is null then
    payer := r;
  else
    -- A batch is refunded only when none of its requests is still running or has worked.
    if exists (select 1 from public.ai_requests where user_id = p_user_id and batch_id = r.batch_id
               and failed_at is null and request_id <> p_request_id) then
      return jsonb_build_object('refunded', false);
    end if;
    select * into payer from public.ai_requests where user_id = p_user_id and batch_id = r.batch_id
      and refunded_at is null and (charged_bucket is not null or pack_id is not null)
      order by created_at desc limit 1 for update;
    if not found then return jsonb_build_object('refunded', false); end if;
  end if;
  if payer.refunded_at is not null or (payer.charged_bucket is null and payer.pack_id is null) then
    return jsonb_build_object('refunded', false);
  end if;
  if payer.pack_id is not null then
    update private.ai_use_packs set uses_used = greatest(0, uses_used - 1) where id = payer.pack_id;
  else
    update public.ai_usage_counters set used = greatest(0, used - 1) where bucket = payer.charged_bucket;
  end if;
  update public.ai_requests set refunded_at = now() where user_id = p_user_id and request_id = payer.request_id;
  if r.batch_id is not null then
    update public.ai_batches set charged = false where user_id = p_user_id and batch_id = r.batch_id;
  end if;
  return jsonb_build_object('refunded', true);
end;
$$;

-- Owner tool (SQL editor only): grant a pack by the code the learner sends.
create or replace function private.grant_ai_pack(p_code text, p_kind text, p_uses integer default null,
  p_days integer default null, p_note text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  prefix text := lower(regexp_replace(coalesce(p_code, ''), '^\s*SOC-|\s', '', 'gi'));
  matches uuid[];
  uses integer := coalesce(p_uses, case p_kind when 'month' then 30 when 'exam' then 75 when 'trial' then 10 end);
  days integer := coalesce(p_days, case p_kind when 'month' then 30 when 'exam' then 90 when 'trial' then 30 end);
  pack_id bigint;
begin
  if prefix !~ '^[0-9a-f]{8}$' then raise exception 'Mã phải có dạng SOC-XXXXXXXX (8 ký tự)'; end if;
  if p_kind not in ('trial', 'month', 'exam', 'other') or uses is null or days is null
     or uses not between 1 and 10000 or days not between 1 and 3660 then
    raise exception 'Gói không hợp lệ: dùng month, exam, trial (hoặc other kèm số lượt và số ngày)';
  end if;
  select array_agg(id) into matches from auth.users where id::text like prefix || '%' and not is_anonymous;
  if coalesce(array_length(matches, 1), 0) <> 1 then
    raise exception 'Mã % khớp % tài khoản', p_code, coalesce(array_length(matches, 1), 0);
  end if;
  insert into private.ai_use_packs(user_id, kind, uses_total, expires_at, note)
    values (matches[1], p_kind, uses, now() + make_interval(days => days), left(coalesce(p_note, ''), 500))
    returning id into pack_id;
  return jsonb_build_object('pack', pack_id, 'user', matches[1], 'uses', uses, 'expires', now() + make_interval(days => days));
end;
$$;

revoke all on function private.ensure_welcome_pack(uuid), private.pack_uses_left(uuid),
  private.grant_ai_pack(text, text, integer, integer, text) from public, anon, authenticated, service_role;
revoke all on function public.get_ai_usage(uuid, boolean, integer), public.refund_ai_request(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.get_ai_usage(uuid, boolean, integer), public.refund_ai_request(uuid, uuid) to service_role;

notify pgrst, 'reload schema';
commit;
