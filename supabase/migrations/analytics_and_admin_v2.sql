-- BARI Analytics & Admin Dashboard v2 Migration
-- Safe to run multiple times (idempotent). Run in Supabase Dashboard -> SQL Editor.
-- Fixes: column reference "user_id" is ambiguous in admin_users_summary().
-- Adds: public.analytics_events + RLS + comprehensive aggregated admin RPCs.

-- 1. Ensure admin_users & is_admin() exist
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;

drop policy if exists "read own admin status" on public.admin_users;
create policy "read own admin status"
  on public.admin_users for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admin_users au where au.user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 2. Structured non-sensitive event tracking table
create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  event_category text not null default 'app',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists analytics_events_user_created on public.analytics_events (user_id, created_at desc);
create index if not exists analytics_events_type_created on public.analytics_events (event_type, created_at desc);
create index if not exists analytics_events_created on public.analytics_events (created_at desc);

alter table public.analytics_events enable row level security;

-- Authenticated users may only insert their own events. No select/update/delete for regular users.
drop policy if exists "insert own analytics event" on public.analytics_events;
create policy "insert own analytics event"
  on public.analytics_events for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- 3. Comprehensive aggregated dashboard stats RPC (supports 7/30/90 days or custom range)
create or replace function public.admin_dashboard_stats(
  days_back int default 30,
  start_date date default null,
  end_date date default null
)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_end date := coalesce(end_date, current_date);
  v_span int := greatest(1, least(coalesce(days_back, 30), 365));
  v_start date := coalesce(start_date, v_end - v_span);
  v_prev_end date := v_start - 1;
  v_prev_start date := v_prev_end - (v_end - v_start);

  v_total_users int;
  v_new_users int;
  v_prev_new_users int;
  v_dau int;
  v_wau int;
  v_mau int;
  v_returning_users int;
  v_inactive_users int;

  v_total_sessions int;
  v_prev_sessions int;
  v_workouts_total int;
  v_prev_workouts int;
  v_meals_logged int;
  v_daily_logs_count int;
  v_challenge_joins int;
  v_challenge_completed int;

  v_workout_plans_generated int;
  v_workout_plans_viewed int;
  v_workout_plans_modified int;
  v_workout_plans_accepted int;
  v_nutrition_plans_generated int;
  v_nutrition_plans_viewed int;
  v_nutrition_plans_modified int;
  v_nutrition_plans_accepted int;
  v_preferences_updated int;
  v_plan_adjustments int;
  v_feedback_submitted int;

  v_adjustment_categories jsonb;
  v_popular_challenges jsonb;
  v_activity_series jsonb;
  v_registrations_series jsonb;
  v_has_event_tracking boolean;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select exists(select 1 from public.analytics_events limit 1) into v_has_event_tracking;

  select count(*)::int into v_total_users from public.profiles;
  select count(*)::int into v_new_users from public.profiles p where p.created_at::date between v_start and v_end;
  select count(*)::int into v_prev_new_users from public.profiles p where p.created_at::date between v_prev_start and v_prev_end;

  select count(distinct act.uid)::int into v_dau
  from (
    select dl.user_id as uid from public.daily_logs dl where dl.day = current_date
    union
    select wd.user_id as uid from public.workouts_done wd where wd.day = current_date
    union
    select m.user_id as uid from public.meals m where m.day = current_date
    union
    select ae.user_id as uid from public.analytics_events ae where ae.created_at::date = current_date
  ) act;

  select count(distinct act.uid)::int into v_wau
  from (
    select dl.user_id as uid from public.daily_logs dl where dl.day >= current_date - 7
    union
    select wd.user_id as uid from public.workouts_done wd where wd.day >= current_date - 7
    union
    select m.user_id as uid from public.meals m where m.day >= current_date - 7
    union
    select ae.user_id as uid from public.analytics_events ae where ae.created_at::date >= current_date - 7
  ) act;

  select count(distinct act.uid)::int into v_mau
  from (
    select dl.user_id as uid from public.daily_logs dl where dl.day >= current_date - 30
    union
    select wd.user_id as uid from public.workouts_done wd where wd.day >= current_date - 30
    union
    select m.user_id as uid from public.meals m where m.day >= current_date - 30
    union
    select ae.user_id as uid from public.analytics_events ae where ae.created_at::date >= current_date - 30
  ) act;

  -- Returning users: active on >= 2 distinct days in the selected window
  select count(*)::int into v_returning_users
  from (
    select d.uid
    from (
      select dl.user_id as uid, dl.day as dday from public.daily_logs dl where dl.day between v_start and v_end
      union
      select wd.user_id as uid, wd.day as dday from public.workouts_done wd where wd.day between v_start and v_end
      union
      select m.user_id as uid, m.day as dday from public.meals m where m.day between v_start and v_end
    ) d
    group by d.uid
    having count(distinct d.dday) >= 2
  ) r;

  v_inactive_users := greatest(0, v_total_users - v_mau);

  select count(*)::int into v_total_sessions
  from public.analytics_events ae
  where ae.event_type in ('session_start', 'login')
    and ae.created_at::date between v_start and v_end;

  select count(*)::int into v_prev_sessions
  from public.analytics_events ae
  where ae.event_type in ('session_start', 'login')
    and ae.created_at::date between v_prev_start and v_prev_end;

  select count(*)::int into v_workouts_total from public.workouts_done wd where wd.day between v_start and v_end;
  select count(*)::int into v_prev_workouts from public.workouts_done wd where wd.day between v_prev_start and v_prev_end;
  select count(*)::int into v_meals_logged from public.meals m where m.day between v_start and v_end;
  select count(*)::int into v_daily_logs_count from public.daily_logs dl where dl.day between v_start and v_end;

  select count(*)::int into v_challenge_joins from public.challenge_members;
  select count(*)::int into v_challenge_completed
  from public.challenge_members cm
  join public.challenges c on c.id = cm.challenge_id
  where cm.progress >= c.target;

  -- Event-backed plan & personalization metrics
  select count(*)::int into v_workout_plans_generated from public.analytics_events ae where ae.event_type = 'workout_plan_generated' and ae.created_at::date between v_start and v_end;
  select count(*)::int into v_workout_plans_viewed from public.analytics_events ae where ae.event_type = 'workout_plan_viewed' and ae.created_at::date between v_start and v_end;
  select count(*)::int into v_workout_plans_modified from public.analytics_events ae where ae.event_type = 'workout_plan_modified' and ae.created_at::date between v_start and v_end;
  select count(*)::int into v_workout_plans_accepted from public.analytics_events ae where ae.event_type = 'workout_plan_accepted' and ae.created_at::date between v_start and v_end;

  select count(*)::int into v_nutrition_plans_generated from public.analytics_events ae where ae.event_type = 'nutrition_plan_generated' and ae.created_at::date between v_start and v_end;
  select count(*)::int into v_nutrition_plans_viewed from public.analytics_events ae where ae.event_type = 'nutrition_plan_viewed' and ae.created_at::date between v_start and v_end;
  select count(*)::int into v_nutrition_plans_modified from public.analytics_events ae where ae.event_type = 'nutrition_plan_modified' and ae.created_at::date between v_start and v_end;
  select count(*)::int into v_nutrition_plans_accepted from public.analytics_events ae where ae.event_type = 'nutrition_plan_accepted' and ae.created_at::date between v_start and v_end;

  select count(*)::int into v_preferences_updated from public.analytics_events ae where ae.event_type = 'preferences_updated' and ae.created_at::date between v_start and v_end;
  select count(*)::int into v_plan_adjustments from public.analytics_events ae where ae.event_type = 'plan_adjustment_requested' and ae.created_at::date between v_start and v_end;
  select count(*)::int into v_feedback_submitted from public.analytics_events ae where ae.event_type = 'plan_feedback_submitted' and ae.created_at::date between v_start and v_end;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb) into v_adjustment_categories
  from (
    select
      coalesce(ae.metadata->>'category', 'כללי') as category,
      count(*)::int as cnt
    from public.analytics_events ae
    where ae.event_type in ('plan_adjustment_requested', 'workout_plan_modified', 'nutrition_plan_modified')
      and ae.created_at::date between v_start and v_end
    group by coalesce(ae.metadata->>'category', 'כללי')
    order by cnt desc
    limit 10
  ) t;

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
      g.day::date as day,
      count(distinct dl.user_id)::int as active_users,
      (select count(*)::int from public.workouts_done wd where wd.day = g.day::date) as workouts
    from generate_series(v_start, v_end, interval '1 day') g(day)
    left join public.daily_logs dl on dl.day = g.day::date
    group by g.day
    order by g.day
  ) t;

  select coalesce(jsonb_agg(row_to_json(t) order by t.day), '[]'::jsonb) into v_registrations_series
  from (
    select
      g.day::date as day,
      count(p.id)::int as registrations
    from generate_series(v_start, v_end, interval '1 day') g(day)
    left join public.profiles p on p.created_at::date = g.day::date
    group by g.day
    order by g.day
  ) t;

  return jsonb_build_object(
    'rangeStart', v_start,
    'rangeEnd', v_end,
    'hasEventTracking', v_has_event_tracking,
    'totalUsers', v_total_users,
    'newUsers', v_new_users,
    'prevNewUsers', v_prev_new_users,
    'dau', v_dau,
    'wau', v_wau,
    'mau', v_mau,
    'returningUsers', v_returning_users,
    'inactiveUsers', v_inactive_users,
    'totalSessions', v_total_sessions,
    'prevSessions', v_prev_sessions,
    'workoutsTotal', v_workouts_total,
    'prevWorkouts', v_prev_workouts,
    'mealsLogged', v_meals_logged,
    'dailyLogsCount', v_daily_logs_count,
    'challengeJoins', v_challenge_joins,
    'challengeCompleted', v_challenge_completed,
    'workoutPlansGenerated', v_workout_plans_generated,
    'workoutPlansViewed', v_workout_plans_viewed,
    'workoutPlansModified', v_workout_plans_modified,
    'workoutPlansAccepted', v_workout_plans_accepted,
    'nutritionPlansGenerated', v_nutrition_plans_generated,
    'nutritionPlansViewed', v_nutrition_plans_viewed,
    'nutritionPlansModified', v_nutrition_plans_modified,
    'nutritionPlansAccepted', v_nutrition_plans_accepted,
    'preferencesUpdated', v_preferences_updated,
    'planAdjustments', v_plan_adjustments,
    'feedbackSubmitted', v_feedback_submitted,
    'adjustmentCategories', v_adjustment_categories,
    'popularChallenges', v_popular_challenges,
    'activitySeries', v_activity_series,
    'registrationsSeries', v_registrations_series
  );
end;
$$;
revoke all on function public.admin_dashboard_stats(int, date, date) from public, anon;
grant execute on function public.admin_dashboard_stats(int, date, date) to authenticated;

-- 4. FIXED admin_users_summary() – fully qualified column names (eliminates ambiguous user_id error)
drop function if exists public.admin_users_summary(text);
create or replace function public.admin_users_summary(search_text text default '')
returns table (
  user_id text,
  created_at timestamptz,
  last_login_at timestamptz,
  last_active_day date,
  sessions_count int,
  workout_plans_count int,
  nutrition_plans_count int,
  workouts_count int,
  adjustments_count int,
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
    select u.uid, max(u.aday) as last_day
    from (
      select dl.user_id as uid, dl.day as aday from public.daily_logs dl
      union all
      select wd.user_id as uid, wd.day as aday from public.workouts_done wd
      union all
      select m.user_id as uid, m.day as aday from public.meals m
      union all
      select ae.user_id as uid, ae.created_at::date as aday from public.analytics_events ae
    ) u
    group by u.uid
  ),
  ev_counts as (
    select
      ae.user_id as uid,
      max(ae.created_at) filter (where ae.event_type in ('login', 'session_start')) as last_login,
      count(*) filter (where ae.event_type in ('login', 'session_start'))::int as sess_cnt,
      count(*) filter (where ae.event_type = 'workout_plan_generated')::int as wp_cnt,
      count(*) filter (where ae.event_type = 'nutrition_plan_generated')::int as np_cnt,
      count(*) filter (where ae.event_type in ('plan_adjustment_requested', 'workout_plan_modified', 'nutrition_plan_modified'))::int as adj_cnt
    from public.analytics_events ae
    group by ae.user_id
  ),
  w_counts as (
    select wd.user_id as uid, count(*)::int as cnt from public.workouts_done wd group by wd.user_id
  ),
  c_counts as (
    select cm.user_id as uid, count(*)::int as cnt from public.challenge_members cm group by cm.user_id
  )
  select
    left(p.id::text, 8) as user_id,
    p.created_at as created_at,
    ec.last_login as last_login_at,
    la.last_day as last_active_day,
    coalesce(ec.sess_cnt, 0) as sessions_count,
    coalesce(ec.wp_cnt, case when p.plan is not null then 1 else 0 end) as workout_plans_count,
    coalesce(ec.np_cnt, case when p.coach is not null then 1 else 0 end) as nutrition_plans_count,
    coalesce(wc.cnt, 0) as workouts_count,
    coalesce(ec.adj_cnt, 0) as adjustments_count,
    coalesce(cc.cnt, 0) as challenges_count,
    case
      when la.last_day >= current_date - 7 then 'פעיל'
      when la.last_day >= current_date - 30 then 'בינוני'
      else 'לא פעיל'
    end as status
  from public.profiles p
  left join last_activity la on la.uid = p.id
  left join ev_counts ec on ec.uid = p.id
  left join w_counts wc on wc.uid = p.id
  left join c_counts cc on cc.uid = p.id
  where (coalesce(search_text, '') = '' or p.id::text ilike '%' || search_text || '%')
  order by la.last_day desc nulls last, p.created_at desc
  limit 250;
end;
$$;
revoke all on function public.admin_users_summary(text) from public, anon;
grant execute on function public.admin_users_summary(text) to authenticated;

-- 5. Individual anonymized user activity profile & chronological timeline
create or replace function public.admin_user_activity(target_user_prefix text)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid;
  v_created_at timestamptz;
  v_has_plan boolean;
  v_has_coach boolean;
  v_workouts_count int;
  v_challenges_count int;
  v_timeline jsonb;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if coalesce(length(trim(target_user_prefix)), 0) < 6 then
    raise exception 'invalid user prefix';
  end if;

  select p.id, p.created_at, (p.plan is not null), (p.coach is not null)
  into v_uid, v_created_at, v_has_plan, v_has_coach
  from public.profiles p
  where left(p.id::text, 8) = left(trim(target_user_prefix), 8)
  limit 1;

  if v_uid is null then
    return null;
  end if;

  select count(*)::int into v_workouts_count from public.workouts_done wd where wd.user_id = v_uid;
  select count(*)::int into v_challenges_count from public.challenge_members cm where cm.user_id = v_uid;

  select coalesce(jsonb_agg(row_to_json(t) order by t.ts desc), '[]'::jsonb) into v_timeline
  from (
    select ae.created_at as ts, ae.event_type as type, ae.event_category as category, ae.metadata as meta
    from public.analytics_events ae
    where ae.user_id = v_uid
    union all
    select wd.created_at as ts, 'workout_completed'::text as type, 'workout'::text as category,
           jsonb_build_object('minutes', wd.minutes) as meta
    from public.workouts_done wd
    where wd.user_id = v_uid
    order by ts desc
    limit 60
  ) t;

  return jsonb_build_object(
    'userId', left(v_uid::text, 8),
    'createdAt', v_created_at,
    'hasWorkoutPlan', v_has_plan,
    'hasNutritionPlan', v_has_coach,
    'workoutsCount', v_workouts_count,
    'challengesCount', v_challenges_count,
    'timeline', v_timeline
  );
end;
$$;
revoke all on function public.admin_user_activity(text) from public, anon;
grant execute on function public.admin_user_activity(text) to authenticated;
