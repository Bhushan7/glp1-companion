import { describe, expect, it } from 'vitest'
import { safeRedirectPath } from '@/lib/auth/safe-redirect'

describe('safeRedirectPath', () => {
  it.each([
    '/',
    '/dashboard',
    '/logs/2026-01-01',
    '/report?week=3&x=a%20b',
    '/taper#plan',
    '/%2F%2Fevil.com',
  ])('keeps %s', (path) => {
    expect(safeRedirectPath(path)).toBe(path)
  })

  it.each([
    null,
    undefined,
    '',
    'dashboard',
    '.evil.com',
    'evil.com',
    'https://evil.com',
    'javascript:alert(1)',
    '//evil.com',
    '///evil.com',
    '/\\evil.com',
    '\\\\evil.com',
    '/dashboard\\..',
    '@evil.com',
    '/@evil.com',
    '/dashboard?email=a@b.com',
    '/\t/evil.com',
    '/\n/evil.com',
    '/..//evil.com',
    '/.//evil.com',
    '/%2e%2e//evil.com',
    ' /dashboard',
  ])('rejects %j', (path) => {
    expect(safeRedirectPath(path)).toBe('/dashboard')
  })

  it('uses the given fallback', () => {
    expect(safeRedirectPath('//evil.com', '/login')).toBe('/login')
  })
})
