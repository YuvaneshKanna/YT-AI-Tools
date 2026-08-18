---
name: effort-mapping-sync
description: Verify the T-shirt size → points/days mapping agrees between src/lib/agile/effort.ts and supabase/schema.sql. Use PROACTIVELY whenever either file is edited, and whenever asked to check or sync the effort/points/size mapping.
disable-model-invocation: false
---

# Effort mapping sync check

`src/lib/agile/effort.ts` and `supabase/schema.sql` each encode the same
two mappings independently — a test asserts they agree, but that only
catches drift at test time, not while editing. Run this check whenever
either file changes.

## What must match

1. **`SIZE_POINTS`** (`effort.ts`) vs. the `points` generated column on the
   `tasks` table (`schema.sql`, `case size when 'S' then 1 when 'M' then 2
   when 'L' then 3 when 'XL' then 5 else 0 end`).
2. **`SIZE_DAYS`** (`effort.ts`) vs. the `effort_days(p_size)` SQL function
   (`schema.sql`).

## Procedure

1. Read `SIZE_POINTS` and `SIZE_DAYS` from `src/lib/agile/effort.ts`.
2. Read the `points` generated column's `case` expression and the
   `effort_days()` function body from `supabase/schema.sql`.
3. Compare each size (`S`, `M`, `L`, `XL`) across both sources.
4. If they disagree, fix **both** sides to match — don't just silence the
   test. `effort.ts` is the source of truth for what the mapping *should*
   be unless the user says otherwise.
5. Report a one-line "in sync" confirmation, or the specific size(s) and
   values that disagree.

Also run `npm run test -- effort` (or the equivalent `effort.test.ts` file)
after making a change, since that test is the actual guard.
