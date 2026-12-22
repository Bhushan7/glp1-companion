// Error codes we are willing to put in a URL or in auth_events. The values that
// arrive on /auth/callback are attacker-controlled, so anything else is
// collapsed to 'unknown' and never shown or stored.
const KNOWN_CODES = [
  'access_denied',
  'server_error',
  'temporarily_unavailable',
  'invalid_request',
  'unexpected_failure',
  'bad_oauth_state',
  'bad_oauth_callback',
  'bad_code_verifier',
  'pkce_code_verifier_not_found',
  'flow_state_not_found',
  'flow_state_expired',
  'validation_failed',
  'signup_disabled',
  'user_banned',
  'provider_disabled',
  'provider_email_needs_verification',
  'over_request_rate_limit',
  'request_timeout',
  'missing_code',
] as const

export type AuthErrorCode = (typeof KNOWN_CODES)[number] | 'unknown'

export function toAuthErrorCode(value: string | null | undefined): AuthErrorCode {
  return (KNOWN_CODES as readonly string[]).includes(value ?? '')
    ? (value as AuthErrorCode)
    : 'unknown'
}

/** Picks the most specific known code from a provider's `error` and `error_code`. */
export function providerErrorCode(error: string | null, errorCode: string | null): AuthErrorCode {
  const specific = toAuthErrorCode(errorCode)
  return specific !== 'unknown' ? specific : toAuthErrorCode(error)
}

const GENERIC = 'Sign-in did not complete. Please try again.'
const EXPIRED = 'That sign-in attempt expired. Please start again.'
const SAME_BROWSER =
  'Sign-in has to finish in the same browser it started in. Please try again here.'
const UNAVAILABLE = 'Sign-in is temporarily unavailable. Please try again later.'

const MESSAGES: Partial<Record<AuthErrorCode, string>> = {
  access_denied: 'Sign-in was cancelled or access was not granted. Please try again.',
  server_error: UNAVAILABLE,
  temporarily_unavailable: UNAVAILABLE,
  unexpected_failure: UNAVAILABLE,
  request_timeout: UNAVAILABLE,
  over_request_rate_limit: 'Too many sign-in attempts. Please wait a few minutes and try again.',
  bad_oauth_state: EXPIRED,
  flow_state_not_found: EXPIRED,
  flow_state_expired: EXPIRED,
  bad_code_verifier: SAME_BROWSER,
  pkce_code_verifier_not_found: SAME_BROWSER,
  signup_disabled: 'New sign-ups are closed at the moment.',
  user_banned: 'This account cannot sign in. Please contact support.',
  provider_disabled: 'Google sign-in is not available right now.',
  provider_email_needs_verification:
    'Please verify your Google account email address, then try again.',
}

/** Message for /login?error=…; always one of our own strings, never the URL's. */
export function loginErrorMessage(error: string | null): string | null {
  if (!error) return null
  return MESSAGES[toAuthErrorCode(error)] ?? GENERIC
}
