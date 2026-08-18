---
paths:
  - "src/lib/supabase/**"
  - "src/proxy.ts"
  - "src/lib/data/**"
---

# Supabase + Next 16 async APIs

- `cookies()`, `headers()`, and `createClient()` in
  `src/lib/supabase/server.ts` are async-only — always `await` them.
- `@supabase/ssr`'s `setAll` takes a second `headers` argument carrying
  cache-control headers. Apply it to the response — skipping it lets a CDN
  serve one user's session cookie to another.
- `src/proxy.ts` (not `middleware.ts`) runs on the Node.js runtime, not
  Edge.

## Task status writes

Never write a task's `status` column directly in a way that skips the
Postgres trigger — `task_events` is populated by that trigger and is the
only source of per-stage cycle time and future performance history. Update
`status` through the normal row update path; don't insert into
`task_events` by hand or bypass the trigger with a raw SQL path that
writes `status` without going through it.
