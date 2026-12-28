import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  exchange: vi.fn(),
  insert: vi.fn(),
  abortSignal: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => ({ auth: { exchangeCodeForSession: mocks.exchange } }),
  createServiceRoleClient: () => ({ from: () => ({ insert: mocks.insert }) }),
}))

import { GET } from '@/app/auth/callback/route'
import { loginErrorMessage } from '@/lib/auth/errors'

const APP = 'https://app.example'

async function callback(query: string) {
  const res = await GET(new Request(`${APP}/auth/callback${query}`))
  return res.headers.get('location')
}

const loggedRow = () => mocks.insert.mock.calls[0][0]

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_APP_URL', APP)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mocks.exchange.mockReset().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null })
  mocks.abortSignal.mockReset().mockResolvedValue({ error: null })
  mocks.insert.mockReset().mockReturnValue({ abortSignal: mocks.abortSignal })
})

describe('GET /auth/callback', () => {
  it('signs in and logs success', async () => {
    expect(await callback('?code=abc')).toBe(`${APP}/dashboard`)
    expect(loggedRow()).toEqual({
      event: 'sign_in',
      method: 'google',
      outcome: 'success',
      user_id: 'user-1',
      error_code: null,
    })
  })

  it('follows a safe next path', async () => {
    expect(await callback('?code=abc&next=/logs')).toBe(`${APP}/logs`)
  })

  it.each(['@evil.com', '.evil.com', '//evil.com', 'https://evil.com'])(
    'ignores next=%s',
    async (next) => {
      expect(await callback(`?code=abc&next=${encodeURIComponent(next)}`)).toBe(`${APP}/dashboard`)
    }
  )

  it('handles a provider error without exchanging or storing the description', async () => {
    const location = await callback(
      '?error=access_denied&error_description=someone%40example.com+denied&code=abc'
    )
    expect(location).toBe(`${APP}/login?error=access_denied`)
    expect(mocks.exchange).not.toHaveBeenCalled()
    expect(JSON.stringify(loggedRow())).not.toContain('example.com')
    expect(loggedRow()).toMatchObject({ outcome: 'failure', user_id: null })
  })

  it('prefers a known error_code over the broad error', async () => {
    expect(await callback('?error=server_error&error_code=signup_disabled')).toBe(
      `${APP}/login?error=signup_disabled`
    )
  })

  it('never stores an unrecognised code', async () => {
    expect(await callback('?error=someone%40example.com')).toBe(`${APP}/login?error=unknown`)
    expect(loggedRow().error_code).toBe('unknown')
  })

  it('logs a failed code exchange', async () => {
    mocks.exchange.mockResolvedValue({ data: {}, error: { code: 'flow_state_expired' } })
    expect(await callback('?code=abc')).toBe(`${APP}/login?error=flow_state_expired`)
    expect(loggedRow().error_code).toBe('flow_state_expired')
  })

  it('handles a missing code', async () => {
    expect(await callback('')).toBe(`${APP}/login?error=missing_code`)
  })

  it.each([
    ['the insert returns an error', () => mocks.abortSignal.mockResolvedValue({ error: {} })],
    ['the insert throws', () => mocks.abortSignal.mockRejectedValue(new Error('down'))],
  ])('still signs in when %s', async (_name, breakLogging) => {
    breakLogging()
    expect(await callback('?code=abc')).toBe(`${APP}/dashboard`)
  })
})

describe('loginErrorMessage', () => {
  it('returns our own text for any input', () => {
    expect(loginErrorMessage(null)).toBeNull()
    expect(loginErrorMessage('<script>')).toBe('Sign-in did not complete. Please try again.')
    expect(loginErrorMessage('auth_failed')).toBe('Sign-in did not complete. Please try again.')
    expect(loginErrorMessage('access_denied')).toContain('cancelled')
  })
})
