import { cookies } from 'next/headers'

// #1427: __Host- makes the browser enforce Secure, Path=/ and no Domain on
// this cookie, so a sibling subdomain can't set or shadow it. __Host-
// cookies are rejected outright unless Secure is actually set, which dev
// (plain http) never has — so dev keeps the unprefixed name. Kept here so
// every reader and writer of this cookie agrees on the name.
export const LEGACY_SESSION_COOKIE_NAME = 'aframp.session'
export const SESSION_COOKIE_NAME =
  process.env.NODE_ENV === 'production' ? '__Host-aframp.session' : LEGACY_SESSION_COOKIE_NAME

/** Whether the request carries a session cookie, current or legacy-named. Does not validate the payload. */
export async function hasSessionCookie(): Promise<boolean> {
  const cookieStore = await cookies()
  return Boolean(
    cookieStore.get(SESSION_COOKIE_NAME)?.value ?? cookieStore.get(LEGACY_SESSION_COOKIE_NAME)?.value
  )
}
