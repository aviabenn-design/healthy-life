# אורח חיים בריא – Healthy Life

פלטפורמה לניהול אורח חיים בריא: כושר, תזונה ואתגרים חברתיים, עם מנוע התאמה דינמי (Adaptive Lifestyle Engine).
פרויקט בקורס ניתוח ותכנון מערכות מידע א׳.

## Stack
- **Frontend:** React + TypeScript (Vite), web app (PWA-ready), RTL Hebrew
- **Backend / DB:** Supabase – PostgreSQL with Row Level Security, email + password auth
- **AI:** Supabase Edge Function `ai-coach` calling Claude (chat coach + meal-photo recognition)
- **Analytics:** Google Analytics 4 (`VITE_GA_ID`)

## Structure
```
src/lib/engine.ts      the algorithm: Lifestyle Score, 7-day averages, daily adaptation, Smart Challenges
src/lib/repo.ts        data layer: Supabase, or local demo mode when no keys are set
src/lib/store.tsx      app state
src/screens/           Home, Workouts, Food, Metrics, Challenges, AI coach, Profile, Auth
supabase/schema.sql    database schema (already applied to the project)
supabase/functions/    ai-coach edge function
```

## The algorithm (src/lib/engine.ts)
1. **Collects** sleep, steps, water, meals and workouts.
2. **Compares to goals** – Lifestyle Score = 30% fitness + 30% nutrition + 20% water + 20% sleep, and 7-day moving averages.
3. **Adapts the day** – e.g. short sleep or a busy day → +150 kcal protein and a workout shortened to 30 min;
   low step average → today's step goal is the average + 1,000. Smart Challenges are built from the same averages.

## Run locally
```
npm install
cp .env.example .env.local   # fill in Supabase URL + publishable key
npm run dev
```
The app connects to the project's Supabase by default. Set `VITE_DEMO=1` to run with sample data stored in the browser.

## Deploy (Vercel)
Import the GitHub repo in Vercel and deploy; every push to `main` redeploys. Optional: `VITE_GA_ID` for Google Analytics.
