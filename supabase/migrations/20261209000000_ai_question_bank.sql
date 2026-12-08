-- Anonymous bank of real questions the AI explained, for evaluating models and prompts later.
-- One row per distinct question (part + question + options + passage). No user id, no learner choice or reason.
-- Labels: printed_answer (the test's key when the learner gave one); learner-confirmed answers come from
-- joining saved cards (public.mistakes) offline in the scoring script.
create table if not exists public.ai_question_bank (
  question_key text primary key check (length(question_key) = 64),
  part integer not null check (part between 1 and 7),
  question text not null check (length(question) <= 4000),
  options text[] not null default '{}' check (cardinality(options) <= 4),
  context text not null default '' check (length(context) <= 16000),
  printed_answer text check (printed_answer in ('A','B','C','D')),
  ai_answer text check (ai_answer in ('A','B','C','D')),
  answer_source text not null check (answer_source in ('PROVIDED','AI_PROPOSED','MISSING')),
  answer_doubt text check (answer_doubt in ('A','B','C','D')),
  model text not null check (length(model) <= 100),
  effort text not null check (length(effort) <= 20),
  prompt_version text not null check (length(prompt_version) <= 40),
  endpoint text not null check (length(endpoint) <= 40),
  has_images boolean not null default false,
  seen_count integer not null default 1 check (seen_count >= 1),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create index if not exists ai_question_bank_part_idx on public.ai_question_bank (part, last_seen desc);

alter table public.ai_question_bank enable row level security;
revoke all on table public.ai_question_bank from public, anon, authenticated, service_role;

create or replace function public.bank_ai_question(p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.ai_question_bank as bank (
    question_key, part, question, options, context, printed_answer, ai_answer, answer_source, answer_doubt,
    model, effort, prompt_version, endpoint, has_images
  ) values (
    p->>'question_key', (p->>'part')::integer, left(coalesce(p->>'question', ''), 4000),
    coalesce(array(select jsonb_array_elements_text(coalesce(p->'options', '[]'::jsonb))), '{}'),
    left(coalesce(p->>'context', ''), 16000),
    nullif(p->>'printed_answer', ''), nullif(p->>'ai_answer', ''), p->>'answer_source', nullif(p->>'answer_doubt', ''),
    left(p->>'model', 100), left(coalesce(p->>'effort', ''), 20), left(p->>'prompt_version', 40),
    left(p->>'endpoint', 40), coalesce((p->>'has_images')::boolean, false)
  )
  on conflict (question_key) do update set
    -- Keep the latest AI answer (newest model/prompt); never lose a printed key once seen.
    printed_answer = coalesce(excluded.printed_answer, bank.printed_answer),
    ai_answer = excluded.ai_answer,
    answer_source = excluded.answer_source,
    answer_doubt = excluded.answer_doubt,
    model = excluded.model,
    effort = excluded.effort,
    prompt_version = excluded.prompt_version,
    endpoint = excluded.endpoint,
    has_images = bank.has_images or excluded.has_images,
    seen_count = bank.seen_count + 1,
    last_seen = now();
end;
$$;

revoke all on function public.bank_ai_question(jsonb) from public, anon, authenticated;
grant execute on function public.bank_ai_question(jsonb) to service_role;

-- Evaluation export for the backend key: every banked question with its labels.
-- learner_answer = the answer most learners kept on saved cards with the same question and options
-- (letters only; no account ids leave the database).
create or replace function public.question_bank_export(p_limit integer default 5000)
returns table (
  question_key text, part integer, question text, options text[], context text,
  printed_answer text, ai_answer text, answer_source text, answer_doubt text,
  model text, effort text, prompt_version text, seen_count integer, last_seen timestamptz,
  learner_answer text, learner_cards integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.question_key, b.part, b.question, b.options, b.context,
         b.printed_answer, b.ai_answer, b.answer_source, b.answer_doubt,
         b.model, b.effort, b.prompt_version, b.seen_count, b.last_seen,
         l.answer, coalesce(l.cards, 0)::integer
  from public.ai_question_bank b
  left join lateral (
    select substring(m.correct_answer from '^\s*\(([A-D])\)') as answer, count(*) as cards
    from public.mistakes m
    where m.part = b.part
      and m.options = b.options
      and position(b.question in m.question_context) > 0
      and substring(m.correct_answer from '^\s*\(([A-D])\)') is not null
    group by 1
    order by count(*) desc
    limit 1
  ) l on true
  order by b.last_seen desc
  limit greatest(1, least(coalesce(p_limit, 5000), 20000));
$$;

revoke all on function public.question_bank_export(integer) from public, anon, authenticated;
grant execute on function public.question_bank_export(integer) to service_role;
