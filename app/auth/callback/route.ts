import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { providerErrorCode, type AuthErrorCode } from '@/lib/auth/errors'
import { logAuthEvent } from '@/lib/auth/events'
import { safeRedirectPath } from '@/lib/auth/safe-redirect'

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const code = searchParams.get('code')
  const next = safeRedirectPath(searchParams.get('next'))
  const error = searchParams.get('error')
  const errorCode = searchParams.get('error_code')

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

  async function fail(reason: AuthErrorCode) {
    await logAuthEvent({ event: 'sign_in', method: 'google', outcome: 'failure', errorCode: reason })
    const loginUrl = new URL('/login', appUrl)
    loginUrl.searchParams.set('error', reason)
    return NextResponse.redirect(loginUrl)
  }

  // The provider or Supabase Auth refused. error_description is free text that
  // can hold personal data, so it is not logged, stored or forwarded.
  if (error || errorCode || searchParams.get('error_description')) {
    const reason = providerErrorCode(error, errorCode)
    console.error('OAuth provider error:', reason)
    return fail(reason)
  }

  if (!code) return fail('missing_code')

  const supabase = createClient()
  const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)

  if (exchangeError) {
    console.error('exchangeCodeForSession error:', exchangeError.code ?? exchangeError.name)
    return fail(providerErrorCode(null, exchangeError.code ?? null))
  }

  await logAuthEvent({
    event: 'sign_in',
    method: 'google',
    outcome: 'success',
    userId: data.user.id,
  })

  return NextResponse.redirect(new URL(next, appUrl))
}
