import Link from 'next/link'

export default function AuthCodeErrorPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-12">
      <div className="w-full max-w-sm">
        <h1 className="font-display text-2xl font-semibold tracking-tight">
          That link didn&apos;t work
        </h1>
        <p className="mt-2 text-sm text-ink-2">
          Sign-in links expire after an hour and can only be used once. Request a fresh one and
          it should go through.
        </p>
        <Link
          href="/login"
          className="mt-6 inline-block rounded-card bg-signal-500 px-4 py-2.5 text-sm font-semibold text-deck-900 hover:bg-signal-400"
        >
          Back to sign in
        </Link>
      </div>
    </main>
  )
}
