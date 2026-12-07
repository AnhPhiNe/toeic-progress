-- Mốc đo: one more milestone, 'pwa_installed' (the browser's appinstalled event after the learner put the app on
-- the home screen). Applies on top of 20261207000000_milestones.sql; only the fixed list changes, everything else of
-- log_milestone stays as it was (security definer, empty search_path, service role only, daily cap).
-- Each device can now hold at most 15 rows.
-- Deploy order: this migration, then the backend, then the frontend. Before it, the backend answers 503 for the new
-- event and the app ignores it.
-- Idempotent: safe to run more than once.
begin;

alter table private.milestones drop constraint if exists milestones_event_check;
alter table private.milestones add constraint milestones_event_check check (event in (
  'first_open', 'entry_seen', 'demo_open', 'goal_set', 'test_logged', 'capture_sent', 'signed_in',
  'first_card', 'review_done', 'open_d1', 'open_d7', 'quota_hit', 'contact_tap', 'in_app_sheet',
  'pwa_installed'
));

create or replace function public.log_milestone(p_device_id uuid, p_event text, p_user_id uuid default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare today_rows integer;
begin
  if p_device_id is null or p_event is null or p_event not in (
    'first_open', 'entry_seen', 'demo_open', 'goal_set', 'test_logged', 'capture_sent', 'signed_in',
    'first_card', 'review_done', 'open_d1', 'open_d7', 'quota_hit', 'contact_tap', 'in_app_sheet',
    'pwa_installed'
  ) then
    return false;
  end if;
  if p_user_id is not null and not exists (select 1 from auth.users where id = p_user_id) then
    p_user_id := null;
  end if;
  select count(*) into today_rows from private.milestones where created_at > now() - interval '1 day';
  if today_rows >= 50000 then
    return false;
  end if;
  insert into private.milestones(device_id, event, user_id)
  values (p_device_id, p_event, p_user_id)
  on conflict (device_id, event) do update
    set user_id = excluded.user_id
    where private.milestones.user_id is null and excluded.user_id is not null;
  return true;
end;
$$;

revoke all on function public.log_milestone(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.log_milestone(uuid, text, uuid) to service_role;

notify pgrst, 'reload schema';
commit;
