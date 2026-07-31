import type { Metadata } from 'next'
import { LoginForm } from './login-form'

export const metadata: Metadata = {
  title: 'Sign in · Faceless Ops Deck',
}

export default async function LoginPage(props: {
  searchParams: Promise<{ next?: string }>
}) {
  const { next } = await props.searchParams

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-2.5">
          <span
            aria-hidden
            className="h-2.5 w-2.5 rounded-full bg-live-500 tally-live"
          />
          <span className="font-display text-lg font-semibold tracking-tight">
            Faceless Ops Deck
          </span>
        </div>

        <h1 className="font-display text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-2 text-sm text-ink-2">
          We&apos;ll email you a link that signs you straight in. No password to remember.
        </p>

        <div className="mt-7">
          <LoginForm next={next} />
        </div>
      </div>
    </main>
  )
}
