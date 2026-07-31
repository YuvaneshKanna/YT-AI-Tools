import 'server-only'

import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '../supabase/server'
import type { Profile } from '../types'

/**
 * Data Access Layer.
 *
 * Every server-side read of "who is this and what may they do" goes through
 * here, so an authorisation check can't be forgotten in a new page. RLS is the
 * real enforcement; this is the layer that decides what to render and where to
 * redirect.
 *
 * `cache()` memoises per render pass, so calling getProfile() in a layout and
 * again in three components costs one query, not four.
 */

export const getProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null

  // Matched on auth_user_id, not id: a profile can pre-exist as a placeholder
  // and is linked to the auth user by the handle_new_user trigger on signup.
  const { data, error } = await supabase
    .from('profiles')
    .select('id, auth_user_id, email, display_name, role, weekly_capacity_points, avatar_color')
    .eq('auth_user_id', user.id)
    .single()

  if (error || !data) return null
  return data as Profile
})

/** Require any signed-in member. Redirects to login otherwise. */
export const requireProfile = cache(async (): Promise<Profile> => {
  const profile = await getProfile()
  if (!profile) redirect('/login')
  return profile
})

/**
 * Require the strategist role.
 *
 * Belt and braces: RLS already returns nothing to a creator who reaches a
 * strategist-only table, but sending them to their own view is a far better
 * experience than rendering an empty analytics page.
 */
export const requireStrategist = cache(async (): Promise<Profile> => {
  const profile = await requireProfile()
  if (profile.role !== 'strategist') redirect('/')
  return profile
})

export const isStrategist = cache(async (): Promise<boolean> => {
  const profile = await getProfile()
  return profile?.role === 'strategist'
})
