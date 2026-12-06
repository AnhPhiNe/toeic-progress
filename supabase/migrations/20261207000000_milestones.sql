-- Mốc đo cho bản thử (applies on top of 20261202000000_welcome_three_uses): where do visitors from a
-- shared link drop off, and who comes back on day 1 and day 7.
--
-- What is stored: a random device id made by the browser (not tied to the person, no IP, no user agent),
-- the milestone name from a fixed list, the account id when signed in, and the time. One row per
-- device and milestone, so a page reload or a second capture writes nothing new.
-- Rows are private: only the service role writes them (through log_milestone, called by the backend's
-- POST /api/v1/milestone) and the owner reads them in the dashboard (private.milestones,
-- private.milestone_funnel). Account deletion removes the account link (on delete set null); the
-- anonymous device row stays for the counts.
--
-- Abuse: the endpoint needs no login, so each device id is bounded by the fixed list (at most 14 rows)
-- and the table stops accepting rows past 50,000 a day.
-- Deploy order: this migration, then the backend, then the frontend. Without it the backend answers
-- 503 and the app ignores it.
-- Idempotent: safe to run more than once.
begin;

create table if not exists private.milestones (
  device_id uuid not null,
  event text not null check (event in (
    'first_open', 'entry_seen', 'demo_open', 'goal_set', 'test_logged', 'capture_sent', 'signed_in',
    'first_card', 'review_done', 'open_d1', 'open_d7', 'quota_hit', 'contact_tap', 'in_app_sheet'
  )),
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (device_id, event)
);
create index if not exists milestones_day on private.milestones(created_at);
revoke all on table private.milestones from public, anon, authenticated, service_role;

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
    'first_card', 'review_done', 'open_d1', 'open_d7', 'quota_hit', 'contact_tap', 'in_app_sheet'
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

-- The funnel for the dashboard: devices reaching each milestone, by the week they first opened the app.
create or replace view private.milestone_funnel as
  select date_trunc('week', f.created_at)::date as week, m.event, count(*)::int as devices
  from private.milestones m
  join private.milestones f on f.device_id = m.device_id and f.event = 'first_open'
  group by 1, 2;
revoke all on private.milestone_funnel from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';
commit;
