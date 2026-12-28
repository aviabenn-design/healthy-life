-- BARI Admin Dashboard – Secure Role & Aggregated Analytics Migration
-- Run in Supabase Dashboard: SQL Editor -> New query -> paste -> Run.
-- After running, grant admin access to a specific user ID:
--   insert into public.admin_users (user_id) values ('<USER_UUID_HERE>') on conflict do nothing;

-- 1. Admin role table (no client write policies; managed only via SQL / service role)
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

-- Users may only check whether they themselves are an admin; never list other admins or modify the table
drop policy if exists "read own admin status" on public.admin_users;
create policy "read own admin status"
  on public.admin_users for select to authenticated
  using ((select auth.uid()) = user_id);

-- 2. Helper function to verify admin role server-side
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admin_users where user_id = auth.uid()
  );
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 3. Aggregated dashboard statistics (privacy-preserving: no weights, food details, or medical data)
create or replace function public.admin_dashboard_stats(days_back int default 30)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_since date := current_date - greatest(1, least(days_back, 365));
  v_total_users int;
  v_new_users int;
  v_dau int;
  v_wau int;
  v_mau int;
  v_workouts_total int;
  v_meals_logged int;
  v_daily_logs_count int;
  v_challenge_joins int;
  v_challenge_completed int;
  v_popular_challenges jsonb;
  v_activity_series jsonb;
  v_registrations_series jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select count(*)::int into v_total_users from public.profiles;
  select count(*)::int into v_new_users from public.profiles where created_at::date >= v_since;

  select count(distinct user_id)::int into v_dau
  from (
    select user_id from public.daily_logs where day = current_date
    union
    select user_id from public.workouts_done where day = current_date
    union
    select user_id from public.meals where day = current_date
  ) a;

  select count(distinct user_id)::int into v_wau
  from (
    select user_id from public.daily_logs where day >= current_date - 7
    union
    select user_id from public.workouts_done where day >= current_date - 7
    union
    select user_id from public.meals where day >= current_date - 7
  ) a;

  select count(distinct user_id)::int into v_mau
  from (
    select user_id from public.daily_logs where day >= current_date - 30
    union
    select user_id from public.workouts_done where day >= current_date - 30
    union
    select user_id from public.meals where day >= current_date - 30
  ) a;

  select count(*)::int into v_workouts_total from public.workouts_done where day >= v_since;
  select count(*)::int into v_meals_logged from public.meals where day >= v_since;
  select count(*)::int into v_daily_logs_count from public.daily_logs where day >= v_since;

  select count(*)::int into v_challenge_joins from public.challenge_members;
  select count(*)::int into v_challenge_completed
  from public.challenge_members cm
  join public.challenges c on c.id = cm.challenge_id
  where cm.progress >= c.target;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) into v_popular_challenges
  from (
    select
      c.id,
      c.emoji,
      c.title,
      c.target,
      count(cm.user_id)::int as participants,
      count(*) filter (where cm.progress >= c.target)::int as completed
    from public.challenges c
    left join public.challenge_members cm on cm.challenge_id = c.id
    group by c.id, c.emoji, c.title, c.target
    order by participants desc, c.title asc
    limit 10
  ) t;

  select coalesce(jsonb_agg(row_to_json(t) order by t.day), '[]'::jsonb) into v_activity_series
  from (
    select
      d.day::date as day,
      count(distinct l.user_id)::int as active_users,
      (select count(*)::int from public.workouts_done w where w.day = d.day::date) as workouts
    from generate_series(v_since, current_date, interval '1 day') d(day)
    left join public.daily_logs l on l.day = d.day::date
    group by d.day
    order by d.day
  ) t;

  select coalesce(jsonb_agg(row_to_json(t) order by t.day), '[]'::jsonb) into v_registrations_series
  from (
    select
      d.day::date as day,
      count(p.id)::int as registrations
    from generate_series(v_since, current_date, interval '1 day') d(day)
    left join public.profiles p on p.created_at::date = d.day::date
    group by d.day
    order by d.day
  ) t;

  return jsonb_build_object(
    'totalUsers', v_total_users,
    'newUsers', v_new_users,
    'dau', v_dau,
    'wau', v_wau,
    'mau', v_mau,
    'workoutsTotal', v_workouts_total,
    'mealsLogged', v_meals_logged,
    'dailyLogsCount', v_daily_logs_count,
    'challengeJoins', v_challenge_joins,
    'challengeCompleted', v_challenge_completed,
    'popularChallenges', v_popular_challenges,
    'activitySeries', v_activity_series,
    'registrationsSeries', v_registrations_series
  );
end;
$$;
revoke all on function public.admin_dashboard_stats(int) from public, anon;
grant execute on function public.admin_dashboard_stats(int) to authenticated;

-- 4. Privacy-preserving users operational summary (no names, emails, weights, or health logs)
create or replace function public.admin_users_summary(search_text text default '')
returns table (
  user_id text,
  created_at timestamptz,
  last_active_day date,
  workouts_count int,
  challenges_count int,
  status text
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  with last_activity as (
    select u.user_id, max(u.day) as last_day
    from (
      select user_id, day from public.daily_logs
      union all
      select user_id, day from public.workouts_done
      union all
      select user_id, day from public.meals
    ) u
    group by u.user_id
  ),
  w_counts as (
    select user_id, count(*)::int as cnt from public.workouts_done group by user_id
  ),
  c_counts as (
    select user_id, count(*)::int as cnt from public.challenge_members group by user_id
  )
  select
    left(p.id::text, 8) as user_id,
    p.created_at,
    la.last_day as last_active_day,
    coalesce(wc.cnt, 0) as workouts_count,
    coalesce(cc.cnt, 0) as challenges_count,
    case
      when la.last_day >= current_date - 7 then 'פעיל'
      when la.last_day >= current_date - 30 then 'בינוני'
      else 'לא פעיל'
    end as status
  from public.profiles p
  left join last_activity la on la.user_id = p.id
  left join w_counts wc on wc.user_id = p.id
  left join c_counts cc on cc.user_id = p.id
  where (coalesce(search_text, '') = '' or p.id::text ilike '%' || search_text || '%')
  order by la.last_day desc nulls last, p.created_at desc
  limit 200;
end;
$$;
revoke all on function public.admin_users_summary(text) from public, anon;
grant execute on function public.admin_users_summary(text) to authenticated;
