-- Healthy Life – database schema for Supabase (PostgreSQL)
-- Run once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- Every table is protected by Row Level Security: each user sees only their own rows.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  kcal_goal int not null default 2000,
  protein_goal int not null default 120,
  carbs_goal int not null default 220,
  fat_goal int not null default 65,
  water_goal int not null default 8,
  steps_goal int not null default 10000,
  sleep_goal numeric(3,1) not null default 8,
  workouts_per_week int not null default 3,
  weight_goal numeric(5,1),
  created_at timestamptz not null default now()
);

create table if not exists public.daily_logs (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  steps int not null default 0,
  water int not null default 0,
  sleep numeric(3,1) not null default 0,
  primary key (user_id, day)
);

create table if not exists public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  slot text not null check (slot in ('breakfast','lunch','dinner','snack')),
  name text not null,
  kcal int not null default 0,
  protein int not null default 0,
  carbs int not null default 0,
  fat int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists meals_user_day on public.meals (user_id, day);

create table if not exists public.workouts_done (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  workout_key text not null,
  minutes int not null,
  kcal int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists workouts_user_day on public.workouts_done (user_id, day);

create table if not exists public.weights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  kg numeric(5,1) not null
);
create index if not exists weights_user_day on public.weights (user_id, day);

-- Challenges are shared by everyone; membership is per user.
create table if not exists public.challenges (
  id text primary key,
  emoji text not null,
  title text not null,
  subtitle text not null,
  target int not null,
  points int not null
);

create table if not exists public.challenge_members (
  challenge_id text not null references public.challenges(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  progress int not null default 0,
  joined_at timestamptz not null default now(),
  primary key (challenge_id, user_id)
);

-- Row Level Security
alter table public.profiles enable row level security;
alter table public.daily_logs enable row level security;
alter table public.meals enable row level security;
alter table public.workouts_done enable row level security;
alter table public.weights enable row level security;
alter table public.challenges enable row level security;
alter table public.challenge_members enable row level security;

create policy "own profile" on public.profiles for all to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "own logs" on public.daily_logs for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own meals" on public.meals for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own workouts" on public.workouts_done for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own weights" on public.weights for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "read challenges" on public.challenges for select to authenticated using (true);
create policy "own memberships" on public.challenge_members for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Participant counts without exposing who joined
create or replace function public.challenge_counts()
returns table (challenge_id text, participants int)
language sql stable security definer set search_path = '' as $$
  select challenge_id, count(*)::int from public.challenge_members group by challenge_id
$$;
revoke all on function public.challenge_counts() from public, anon;
grant execute on function public.challenge_counts() to authenticated;

-- A profile row is created automatically when someone signs up.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name) values (new.id, coalesce(new.raw_user_meta_data->>'name', ''));
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Starter challenges
insert into public.challenges (id, emoji, title, subtitle, target, points) values
  ('steps10k', '👟', '10K צעדים ביום', '7 ימים ברצף', 7, 150),
  ('water8', '💧', '8 כוסות מים', 'שבוע של שתייה מלאה', 7, 100),
  ('smart-steps', '🚶', '+1,000 צעדים ביום', 'אתגר חכם לפי הממוצע שלך', 7, 120),
  ('smart-workouts', '🏋️', 'כל האימונים השבוע', 'אתגר חכם לפי התוכנית שלך', 3, 120),
  ('smart-sleep', '🌙', 'שינה של 7.5+ שעות', 'אתגר חכם לפי השינה שלך', 7, 100),
  ('smart-protein', '🥚', 'ארוחת בוקר עשירה בחלבון', '25 גרם חלבון לפחות, 5 ימים', 5, 80)
on conflict (id) do nothing;

-- ---------------- Friends (added later) ----------------
-- See migration "friends_and_leaderboard": profiles.invite_code, public.friendships,
-- my_invite_code(), accept_invite(code), friends_leaderboard().
-- Friends see only each other's first name and weekly points, never raw data.

-- ---------------- Onboarding (added later) ----------------
-- profiles.onboarding jsonb (questionnaire answers), profiles.plan jsonb (weekly workout plan),
-- profiles.onboarded_at timestamptz. A user without onboarded_at sees the questionnaire.
-- profiles.coach jsonb: what the AI wrote after the questionnaire (summary, nutrition tips, sample day)
-- products: barcode products typed by users from the label (shared, read by any signed-in user);
-- lookups try this table first, then Open Food Facts.
-- health_tokens + new_health_token(): personal token for the health-sync Edge Function (phone -> steps/sleep)
-- recipes, recipe_comments, recipe_likes + storage bucket recipe-images: community recipes
