<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Next 16 changes already hit in this repo

- **`middleware.ts` is now `proxy.ts`** (`src/proxy.ts`), exporting `proxy`. It runs
  on the Node.js runtime, not Edge.
- **`cookies()` and `headers()` are async-only.** So is `createClient()` in
  `src/lib/supabase/server.ts`.
- **`params` and `searchParams` are Promises** and must be awaited.
- **Turbopack is the default** for both `next dev` and `next build`.
- `@supabase/ssr`'s `setAll` takes a **second `headers` argument** carrying
  cache-control headers. They must be applied to the response, or a CDN can
  serve one user's session cookie to another.

## Project conventions

- **Never write a task status directly in a way that skips the DB trigger.**
  `task_events` is populated by a Postgres trigger and is the only source of
  per-stage cycle time and future performance history.
- **All strategist/creator wording lives in `src/lib/vocab.ts`.** Agile jargon
  must not reach the creator view.
- **`src/lib/agile/` stays pure** — no I/O, no `new Date()` inside functions.
  Callers pass today's date in so the logic stays testable. It has real test
  coverage; keep it that way.
- The size→points mapping is duplicated in `src/lib/agile/effort.ts` and as a
  generated column in `supabase/schema.sql`. Change both together; a test
  asserts they agree.
- Status colours (red/amber/mint) mean something. Don't use them decoratively.

## Claude Code workflow practices

Distilled from [shanraisshan/claude-code-best-practice](https://github.com/shanraisshan/claude-code-best-practice)
— full reference vendored in `docs/claude-code-best-practice/`. Project-specific
config lives in `.claude/settings.json`, `.claude/rules/`, and `.claude/skills/`.

- Start complex or multi-file changes in plan mode; get the plan approved
  before editing.
- `.claude/rules/*.md` with `paths:` frontmatter lazy-load only when a
  matching file is touched, unlike this file which loads every session —
  prefer adding a scoped rule over growing this file past ~200 lines.
- Manually `/compact` around 50% context usage on long sessions rather than
  waiting for autocompact.
- Run long-running commands (`npm run dev`, watch modes) as background
  tasks so log output stays visible instead of blocking.
- When reporting a UI bug, include a screenshot — Playwright/Chrome DevTools
  MCP can capture one directly.
- Prefer a feature-specific subagent with a preloaded skill over a
  general-purpose agent for repeated, well-scoped work.
