'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

type Status = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'error'; message: string }

export function LoginForm({ next }: { next?: string }) {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<Status>({ kind: 'idle' })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setStatus({ kind: 'sending' })

    const supabase = createClient()
    const callback = new URL('/auth/callback', window.location.origin)
    if (next) callback.searchParams.set('next', next)

    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: callback.toString() },
    })

    if (error) {
      setStatus({ kind: 'error', message: error.message })
      return
    }
    setStatus({ kind: 'sent' })
  }

  if (status.kind === 'sent') {
    return (
      <div
        role="status"
        className="rounded-card border border-flow-500/30 bg-flow-500/10 p-4"
      >
        <p className="text-sm font-medium text-ink-1">Check your inbox</p>
        <p className="mt-1 text-sm text-ink-2">
          We sent a sign-in link to <span className="readout">{email}</span>. It expires in an
          hour.
        </p>
        <button
          type="button"
          onClick={() => setStatus({ kind: 'idle' })}
          className="mt-3 text-sm text-signal-400 underline underline-offset-4 hover:text-signal-500"
        >
          Use a different email
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="email" className="block text-sm font-medium text-ink-2">
          Work email
        </label>
        <input
          id="email"
          type="email"
          required
          autoComplete="email"
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="mt-1.5 w-full rounded-card border border-deck-600 bg-deck-800 px-3 py-2.5 text-base text-ink-1 placeholder:text-ink-3 focus:border-signal-500 focus:outline-none"
        />
      </div>

      {status.kind === 'error' && (
        <p role="alert" className="text-sm text-live-500">
          {status.message}
        </p>
      )}

      <button
        type="submit"
        disabled={status.kind === 'sending' || email.trim() === ''}
        className="w-full rounded-card bg-signal-500 px-4 py-2.5 text-sm font-semibold text-deck-900 transition-colors hover:bg-signal-400 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {status.kind === 'sending' ? 'Sending…' : 'Email me a sign-in link'}
      </button>
    </form>
  )
}
