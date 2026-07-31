import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

/**
 * Proxy — what earlier Next.js versions called Middleware (renamed in Next 16).
 *
 * Two jobs, both cheap:
 *   1. Refresh the Supabase auth cookie so server components see a live session.
 *   2. An *optimistic* redirect for signed-out visitors.
 *
 * Deliberately not the security boundary. Real authorisation happens in the
 * database via RLS, with the DAL in src/lib/auth/dal.ts as the second gate.
 * This runs on every request including prefetches, so it never hits the DB.
 */

const PUBLIC_ROUTES = [
  '/login',
  '/auth/callback',
  '/auth/auth-code-error',
  // Design preview with fixture data. The route itself 404s in production, so
  // this only ever opens it up on a developer's machine.
  ...(process.env.NODE_ENV === 'production' ? [] : ['/preview']),
]

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet, headers) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value)
          }
          response = NextResponse.next({ request })
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options)
          }
          // Without these a CDN could cache a response carrying one user's
          // session cookie and hand it to somebody else.
          for (const [key, value] of Object.entries(headers ?? {})) {
            response.headers.set(key, value)
          }
        },
      },
    },
  )

  // getUser() revalidates the token with Supabase, unlike getSession().
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl
  const isPublic = PUBLIC_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  )

  if (!user && !isPublic) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    // Send them back where they were headed once they are signed in.
    url.searchParams.set('next', pathname)
    return NextResponse.redirect(url)
  }

  if (user && pathname === '/login') {
    const url = request.nextUrl.clone()
    url.pathname = '/'
    url.search = ''
    return NextResponse.redirect(url)
  }

  return response
}

export const config = {
  matcher: [
    /*
     * Everything except static assets and image files — auth cookies need
     * refreshing on real page and API requests only.
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
