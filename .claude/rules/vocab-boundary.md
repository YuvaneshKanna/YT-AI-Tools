---
paths:
  - "src/lib/vocab.ts"
  - "src/components/creator/**"
---

# Strategist/creator vocabulary boundary

All strategist/creator wording lives in `src/lib/vocab.ts` — agile jargon
(sprint, points, velocity, status names like `in_progress`) must not reach
the creator view.

- If a term isn't in `vocab.ts`, it shouldn't be rendered to a creator.
  Route new creator-facing copy through a `{ strategist, creator }` pair
  there rather than hardcoding a string in a component.
- Creator-column copy names the thing the person did or should do next —
  never a ratio, never a rank against a teammate.
- Column-header strings have a short and a long form
  (`TASK_TYPE_LABELS` vs. `TASK_TYPE_SHORT`) — write both out; don't derive
  one by truncating the other.
