export const DEFAULT_REDIRECT = '/dashboard'

// Only used to resolve relative paths; `.invalid` can never be a real host.
const PLACEHOLDER_ORIGIN = 'http://placeholder.invalid'

/**
 * Returns `value` if it is a same-origin relative path, otherwise `fallback`.
 * Use it on every redirect target that comes from a request.
 */
export function safeRedirectPath(
  value: string | null | undefined,
  fallback: string = DEFAULT_REDIRECT
): string {
  // One leading slash only. This also rejects absolute URLs and bare hosts.
  if (!value || !value.startsWith('/') || value.startsWith('//')) return fallback

  // Browsers read `\` as `/` and drop tabs and newlines, so `/\t/evil.com`
  // would become `//evil.com`.
  if (/[\\@\u0000-\u001f\u007f]/.test(value)) return fallback

  const url = new URL(value, PLACEHOLDER_ORIGIN)

  // Dot segments can collapse into a protocol-relative path: `/..//evil.com`.
  if (url.origin !== PLACEHOLDER_ORIGIN || url.pathname.startsWith('//')) return fallback

  return `${url.pathname}${url.search}${url.hash}`
}
