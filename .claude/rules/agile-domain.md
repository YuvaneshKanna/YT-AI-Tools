---
paths:
  - "src/lib/agile/**"
---

# `src/lib/agile/` stays pure

This module has real test coverage — keep it that way.

- No I/O. No `new Date()` inside any function here — callers pass today's
  date in (see `suggestDueDate(size, from)` in `effort.ts` for the pattern).
- The size → points mapping in `effort.ts` (`SIZE_POINTS`) must stay in sync
  with the generated `points` column in `supabase/schema.sql`, and
  `SIZE_DAYS` must stay in sync with the `effort_days()` SQL function there.
  Change both sides together — a test asserts they agree.
- `SIZE_LABELS` / `SIZE_HINTS` are the creator-facing strings for this
  module — plain language, no agile vocabulary. See
  `.claude/rules/vocab-boundary.md`.
