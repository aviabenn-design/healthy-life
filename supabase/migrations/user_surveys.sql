-- BARI Basic User Usability Survey Migration
-- Run in Supabase Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to run multiple times (idempotent). Does not modify or delete existing tables or data.

create table if not exists public.user_surveys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  survey_round text not null default 'v1',
  satisfaction int not null check (satisfaction between 1 and 5),
  ease_of_use int not null check (ease_of_use between 1 and 5),
  existing_features jsonb not null default '{}'::jsonb,
  future_features jsonb not null default '{}'::jsonb,
  feedback_text text,
  created_at timestamptz not null default now()
);

-- One submission per user per survey round
create unique index if not exists user_surveys_user_round_uidx
  on public.user_surveys (user_id, survey_round)
  where user_id is not null;

alter table public.user_surveys enable row level security;

-- Authenticated user may insert only their own survey response
drop policy if exists "insert own survey" on public.user_surveys;
create policy "insert own survey"
  on public.user_surveys for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- Authenticated user may read only their own survey row (to know whether they already completed it)
drop policy if exists "read own survey" on public.user_surveys;
create policy "read own survey"
  on public.user_surveys for select to authenticated
  using ((select auth.uid()) = user_id);

-- Admin-only aggregated summary RPC (does not expose individual user IDs)
create or replace function public.admin_survey_summary(p_round text default 'v1')
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_total int;
  v_avg_satisfaction numeric;
  v_avg_ease numeric;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select
    count(*)::int,
    round(avg(us.satisfaction)::numeric, 2),
    round(avg(us.ease_of_use)::numeric, 2)
  into v_total, v_avg_satisfaction, v_avg_ease
  from public.user_surveys us
  where us.survey_round = coalesce(p_round, 'v1');

  return jsonb_build_object(
    'round', coalesce(p_round, 'v1'),
    'totalResponses', coalesce(v_total, 0),
    'avgSatisfaction', v_avg_satisfaction,
    'avgEaseOfUse', v_avg_ease
  );
end;
$$;
revoke all on function public.admin_survey_summary(text) from public, anon;
grant execute on function public.admin_survey_summary(text) to authenticated;
