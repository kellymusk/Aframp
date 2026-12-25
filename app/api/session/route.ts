import { cookies } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'

// #1427: __Host- makes the browser enforce Secure, Path=/ and no Domain on
// this cookie, so a sibling subdomain can't set or shadow it. __Host-
// cookies are rejected outright unless Secure is actually set, which dev
// (plain http) never has — so dev keeps the unprefixed name.
const LEGACY_COOKIE_NAME = 'aframp.session'
const COOKIE_NAME = process.env.NODE_ENV === 'production' ? '__Host-aframp.session' : LEGACY_COOKIE_NAME
const COOKIE_MAX_AGE = 60 * 60 * 24 // 24 hours, matching JWT expiry

type SessionBody = {
  token: string
  userId: string
  merchantId?: string | null
}

function isSessionBody(value: unknown): value is SessionBody {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false

  const body = value as Record<string, unknown>
  return (
    typeof body.token === 'string' &&
    body.token.length > 0 &&
    typeof body.userId === 'string' &&
    body.userId.length > 0 &&
    (body.merchantId === undefined ||
      body.merchantId === null ||
      typeof body.merchantId === 'string')
  )
}

export async function GET() {
  const cookieStore = await cookies()
  // Migration window: a session set before this change only has the
  // legacy, unprefixed cookie. Read it once as a fallback; the next POST
  // (sign-in, or a refresh) rewrites it under COOKIE_NAME.
  const value = cookieStore.get(COOKIE_NAME)?.value ?? cookieStore.get(LEGACY_COOKIE_NAME)?.value
  if (!value) return NextResponse.json(null)
  try {
    return NextResponse.json(JSON.parse(value))
  } catch {
    return NextResponse.json(null)
  }
}

export async function POST(request: NextRequest) {
  if (request.headers.get('origin') !== request.nextUrl.origin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  if (!isSessionBody(body)) {
    return NextResponse.json({ error: 'token and userId are required' }, { status: 400 })
  }

  const payload = JSON.stringify({
    token: body.token,
    userId: body.userId,
    merchantId: body.merchantId ?? null,
    // #867: lets the client warn before the 24h token expires.
    expiresAt: Date.now() + COOKIE_MAX_AGE * 1000,
  })

  const cookieStore = await cookies()
  cookieStore.set(COOKIE_NAME, payload, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    maxAge: COOKIE_MAX_AGE,
    path: '/',
  })
  // Complete the migration: drop the legacy cookie so a stale copy never
  // lingers once this browser has the __Host- one.
  if (COOKIE_NAME !== LEGACY_COOKIE_NAME) cookieStore.delete(LEGACY_COOKIE_NAME)
  return NextResponse.json({ ok: true })
}

export async function DELETE() {
  const cookieStore = await cookies()
  cookieStore.delete(COOKIE_NAME)
  // Sign-out must clear whichever cookie this browser is still holding,
  // even mid-migration.
  if (COOKIE_NAME !== LEGACY_COOKIE_NAME) cookieStore.delete(LEGACY_COOKIE_NAME)
  return NextResponse.json({ ok: true })
}
