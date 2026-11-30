-- Góp ý & báo lỗi (applies on top of 20261126000000_rank_seasons): learners send
-- a short message (bug, idea or question) from the app. Rows are private: only
-- the service role writes them (through submit_feedback) and the owner reads
-- them in the Supabase dashboard (table private.feedback).
--
-- What is stored: the kind, the message, an optional reply email, the page the
-- learner was on and the short error code they saw. No images, no card text.
-- A deleted account takes its feedback rows with it (on delete cascade).
-- At most 10 messages per account per day.
--
-- Deploy order: this migration, then the backend (POST /api/v1/feedback), then
-- the frontend. Without it the backend answers 503 and the app offers email.
-- Idempotent: safe to run more than once.
begin;

create table if not exists private.feedback (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete cascade,
  kind text not null check (kind in ('bug', 'idea', 'question')),
  message text not null check (char_length(message) between 1 and 2000),
  email text check (email is null or char_length(email) <= 200),
  page text check (page is null or char_length(page) <= 120),
  error_code text check (error_code is null or char_length(error_code) <= 40),
  created_at timestamptz not null default now()
);
create index if not exists feedback_user_day on private.feedback(user_id, created_at);
revoke all on table private.feedback from public, anon, authenticated, service_role;

create or replace function public.submit_feedback(
  p_user_id uuid, p_kind text, p_message text, p_email text default null, p_page text default null, p_error_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare today_count integer;
begin
  if p_user_id is null or p_kind not in ('bug', 'idea', 'question') or coalesce(char_length(btrim(p_message)), 0) = 0 then
    raise exception 'Invalid feedback';
  end if;
  select count(*) into today_count from private.feedback
   where user_id = p_user_id and created_at > now() - interval '1 day';
  if today_count >= 10 then
    return jsonb_build_object('accepted', false, 'reason', 'daily_limit');
  end if;
  insert into private.feedback(user_id, kind, message, email, page, error_code)
  values (p_user_id, p_kind, left(btrim(p_message), 2000), nullif(left(btrim(coalesce(p_email, '')), 200), ''),
          nullif(left(coalesce(p_page, ''), 120), ''), nullif(left(coalesce(p_error_code, ''), 40), ''));
  return jsonb_build_object('accepted', true);
end;
$$;

revoke all on function public.submit_feedback(uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_feedback(uuid, text, text, text, text, text) to service_role;

notify pgrst, 'reload schema';
commit;
