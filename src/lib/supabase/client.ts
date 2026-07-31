import { createBrowserClient } from '@supabase/ssr'

/**
 * Supabase client for Client Components.
 *
 * Only ever uses the anon key, which is safe to ship to the browser — every
 * query it makes is still filtered by the RLS policies in supabase/schema.sql.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  )
}
