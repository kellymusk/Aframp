import ErrorLayout from '@/components/error/ErrorLayout'
import { hasSessionCookie } from '@/lib/session-cookie'

export default async function NotFound() {
  const signedIn = await hasSessionCookie()

  return (
    <ErrorLayout
      status={404}
      title="Page not found"
      message="That page doesn't exist, or it moved."
      actions={[{ label: 'Back to start', href: signedIn ? '/home' : '/' }]}
    />
  )
}
