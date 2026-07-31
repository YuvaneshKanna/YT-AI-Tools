# Faceless Ops Deck

Sprint board and progress dashboard for a 3-person faceless-YouTube team.

**Cadence:** a sprint is 7 days, a PI (program increment) is 3 sprints = 21 days.

**Two views over one dataset.** The strategist sees the full agile picture —
velocity, cycle time, burndown, combined channel analytics. The two creators see
plain-language progress with no agile jargon. The split is enforced by Postgres
Row-Level Security, not by hiding things in the UI.

## Stack

| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router) · React 19 · TypeScript |
| Styling | Tailwind CSS v4 |
| Database & auth | Supabase (Postgres + magic link + RLS) |
| Charts | Recharts |
| Board | dnd-kit |
| AI digest | Groq `llama-3.3-70b-versatile`, once nightly |
| Hosting | Vercel |

YouTube data is pulled by **n8n**, which writes into Supabase using the
service-role key. The app holds no Google tokens.

## Setup

```bash
npm install
cp .env.example .env.local   # then fill in your Supabase values
npm run dev
```

### 1. Create the database

In Supabase → SQL Editor, paste and run [`supabase/schema.sql`](supabase/schema.sql).
It is idempotent, so re-running it is safe.

### 2. Fill in `.env.local`

From Supabase → Project Settings → API:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Both are public by design — RLS is what protects the data, not the key.

`SUPABASE_SERVICE_ROLE_KEY` bypasses RLS entirely. It belongs only in Vercel's
server-side environment variables and in n8n. Never in client code or the repo.

### 3. Make yourself the strategist

Sign in once at `/login` so your profile row is created, then run:

```sql
update profiles set role = 'strategist', display_name = 'Your Name'
where email = 'you@example.com';
```

Everyone else defaults to `creator`.

## Scripts

```bash
npm run dev        # dev server
npm run build      # production build
npm test           # vitest — the agile date/metric logic
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
```

## Layout

```
src/
  app/               routes (login, auth callback, board)
  components/        shared UI
  lib/
    agile/           pure logic: cadence, effort sizing, flow metrics (+ tests)
    auth/dal.ts      Data Access Layer — every server-side authz check
    supabase/        browser, server and service-role clients
    vocab.ts         strategist <-> creator wording, in one place
  proxy.ts           session refresh + optimistic redirect
supabase/
  schema.sql         tables, enums, triggers, RLS policies
```

### Two things worth knowing before changing code

**`task_events`** records every status transition via a database trigger. It is
the only reason per-stage cycle time and future performance history are
computable — that data cannot be reconstructed after the fact, so don't bypass
it with direct status writes.

**`src/lib/vocab.ts`** holds every strategist/creator wording pair. If a term
isn't in there, it shouldn't be rendered in the creator view.

## Status

- [x] **Phase 0** — scaffold, schema + RLS, magic-link auth, design system
- [ ] **Phase 1** — Kanban board, taxonomy, sizing, work logs, both views, seed data
- [ ] **Phase 2** — channels, n8n ingest contract, combined analytics
- [ ] **Phase 3** — nightly Groq digest, calibration hints, mobile polish
- [ ] **Phase 4** — deploy to Vercel

## Known constraints

- **Vercel Hobby allows one cron run per day**, which the nightly digest fits
  inside. Hobby is also formally personal/non-commercial use.
- **Supabase free pauses a project after 7 days without traffic.** The nightly
  n8n write keeps it awake.
- **Impressions and CTR are not in the YouTube Analytics API** — they exist only
  in Studio. They arrive via the n8n scrape and land in
  `video_metrics.impressions` / `.impressions_ctr` with `source = 'studio_sheet'`.
