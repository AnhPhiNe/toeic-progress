-- Beta launch on a student budget: the welcome pack drops from 5 to 3 uses (enough for one photo batch of
-- wrong answers and one results photo). Packs already granted keep their 5 uses; the monthly 5 stay.
create or replace function public.ensure_ai_packs(p_user_id uuid, p_identity_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare packs record;
begin
  if p_user_id is null or (p_identity_hash is not null and p_identity_hash !~ '^[a-f0-9]{64}$') then
    raise exception 'Invalid pack request';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id and not is_anonymous) then
    return jsonb_build_object('uses', 0, 'expiresAt', null);
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ai:' || p_user_id::text, 20261120));
  if p_identity_hash is not null then
    perform pg_advisory_xact_lock(hashtextextended('id_carry:' || p_identity_hash, 20261122));
    insert into private.ai_use_packs(user_id, kind, uses_total, uses_used, expires_at, note, identity_hash)
      select p_user_id, kind, uses_total, uses_used, expires_at, note, p_identity_hash
      from private.identity_packs where identity_hash = p_identity_hash order by stashed_at
      on conflict do nothing;
    delete from private.identity_packs where identity_hash = p_identity_hash;
    update private.ai_use_packs set identity_hash = p_identity_hash
      where user_id = p_user_id and identity_hash is distinct from p_identity_hash;
    if not exists (select 1 from private.identity_welcome where identity_hash = p_identity_hash) then
      insert into private.ai_use_packs(user_id, kind, uses_total, expires_at, note, identity_hash)
        values (p_user_id, 'welcome', 3, now() + interval '60 days', 'Lượt chào mừng', p_identity_hash)
        on conflict (user_id) where kind = 'welcome' do nothing;
      insert into private.identity_welcome(identity_hash) values (p_identity_hash) on conflict do nothing;
    end if;
  end if;
  select * into packs from private.pack_uses_left(p_user_id);
  return jsonb_build_object('uses', coalesce(packs.uses, 0), 'expiresAt', packs.expires_at);
end;
$$;
