'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export function SignOutButton() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function signOut() {
    setBusy(true)
    await createClient().auth.signOut()
    // refresh() clears cached server-rendered content for the old session.
    router.refresh()
    router.push('/login')
  }

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={busy}
      className="rounded-card border border-deck-600 px-2.5 py-1.5 text-sm text-ink-2 transition-colors hover:border-deck-500 hover:text-ink-1 disabled:opacity-50"
    >
      {busy ? 'Signing out…' : 'Sign out'}
    </button>
  )
}
