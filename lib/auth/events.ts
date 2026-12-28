import { createServiceRoleClient } from '@/lib/supabase/server'
import { toAuthErrorCode, type AuthErrorCode } from '@/lib/auth/errors'

// There is deliberately no free-text or metadata field. Never add passwords,
// tokens, raw emails, IP addresses or health data to auth_events.
export type AuthEvent = {
  event: 'sign_in'
  method: 'google'
} & (
  | { outcome: 'success'; userId: string }
  | { outcome: 'failure'; errorCode: AuthErrorCode }
)

const TIMEOUT_MS = 2000

/** Writes one audit row. Never throws: logging must not break sign-in. */
export async function logAuthEvent(entry: AuthEvent): Promise<void> {
  try {
    const { error } = await createServiceRoleClient()
      .from('auth_events')
      .insert({
        event: entry.event,
        method: entry.method,
        outcome: entry.outcome,
        user_id: entry.outcome === 'success' ? entry.userId : null,
        error_code: entry.outcome === 'failure' ? toAuthErrorCode(entry.errorCode) : null,
      })
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS))

    if (error) console.error('auth_events insert failed:', error.code, error.message)
  } catch (err) {
    console.error('auth_events insert failed:', err instanceof Error ? err.message : 'unknown')
  }
}
