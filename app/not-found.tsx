import { cookies } from 'next/headers'
import ErrorLayout from '@/components/error/ErrorLayout'
import { hasSessionCookie } from '@/lib/session-cookie'

export default async function NotFound() {
  const signedIn = await hasSessionCookie()

// Matches app/api/session/route.ts — not shared from there since that
// module also exports route handlers, which this server component can't import.
const COOKIE_NAME = 'aframp.session'

async function hasSession(): Promise<boolean> {
  const value = (await cookies()).get(COOKIE_NAME)?.value
  if (!value) return false
  try {
    return typeof JSON.parse(value)?.token === 'string'
  } catch {
    return false
  }
}

export default async function NotFound() {
  const signedIn = await hasSession()

  return (
    <ErrorLayout
      status={404}
      title="Page not found"
      message="That page doesn't exist, or it moved."
      actions={[{ label: 'Back to start', href: signedIn ? '/home' : '/' }]}
    />
  )
}
