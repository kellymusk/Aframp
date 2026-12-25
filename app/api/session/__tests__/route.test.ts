// Test the /api/session route: cookie is set and localStorage key is absent
import { POST, DELETE, GET } from '../route'
import { NextRequest } from 'next/server'

const mockCookieSet = jest.fn()
const mockCookieDelete = jest.fn()
const mockCookieGet = jest.fn()

jest.mock('next/headers', () => ({
  cookies: jest.fn(() =>
    Promise.resolve({
      set: mockCookieSet,
      delete: mockCookieDelete,
      get: mockCookieGet,
    })
  ),
}))

const sessionPayload = { token: 'jwt-token', userId: 'user-1', merchantId: 'merchant-1' }

beforeEach(() => {
  mockCookieSet.mockReset()
  mockCookieDelete.mockReset()
  mockCookieGet.mockReset()
})

describe('POST /api/session', () => {
  it('sets an httpOnly, SameSite=Strict cookie with the session data', async () => {
    const req = new NextRequest('http://localhost/api/session', {
      method: 'POST',
      body: JSON.stringify(sessionPayload),
      headers: { 'Content-Type': 'application/json' },
    })

    const res = await POST(req)
    expect(res.status).toBe(200)
    const body = (await res.json()) as { ok: boolean }
    expect(body.ok).toBe(true)

    expect(mockCookieSet).toHaveBeenCalledWith(
      'aframp.session',
      expect.any(String),
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'strict',
      })
    )
    // The route stamps the session with when the cookie expires.
    const stored = JSON.parse(mockCookieSet.mock.calls[0][1] as string) as Record<string, unknown>
    expect(stored).toEqual({ ...sessionPayload, expiresAt: expect.any(Number) })
  })

  it('does not write to localStorage — token is in the httpOnly cookie only', async () => {
    // The route only uses httpOnly cookies — localStorage must never be written
    const setItemSpy = jest.spyOn(Storage.prototype, 'setItem')
    const req = new NextRequest('http://localhost/api/session', {
      method: 'POST',
      body: JSON.stringify(sessionPayload),
      headers: { 'Content-Type': 'application/json' },
    })
    await POST(req)
    // The route handler must not touch localStorage at all
    expect(setItemSpy).not.toHaveBeenCalled()
    setItemSpy.mockRestore()
  })

  it.each([
    ['token', { userId: 'user-1' }],
    ['userId', { token: 'jwt-token' }],
  ])('rejects a payload missing %s with 400 and does not set a cookie', async (_field, body) => {
    const req = new NextRequest('http://localhost/api/session', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    })

    const res = await POST(req)
    expect(res.status).toBe(400)
    await expect(res.json()).resolves.toEqual({ error: 'token and userId are required' })
    expect(mockCookieSet).not.toHaveBeenCalled()
  })

  it('stores a null merchantId and stamps the expiry from the current time', async () => {
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)
    try {
      const req = new NextRequest('http://localhost/api/session', {
        method: 'POST',
        body: JSON.stringify({ token: 'jwt-token', userId: 'user-1' }),
        headers: { 'Content-Type': 'application/json' },
      })

      const res = await POST(req)
      expect(res.status).toBe(200)
      const stored = JSON.parse(mockCookieSet.mock.calls[0][1] as string) as Record<string, unknown>
      expect(stored).toEqual({
        token: 'jwt-token',
        userId: 'user-1',
        merchantId: null,
        expiresAt: 1_700_000_000_000 + 24 * 60 * 60 * 1000,
      })
    } finally {
      nowSpy.mockRestore()
    }
  })

  it('marks the session cookie secure in production', async () => {
    const env = process.env as Record<string, string | undefined>
    const originalEnv = env.NODE_ENV
    env.NODE_ENV = 'production'
    try {
      const req = new NextRequest('http://localhost/api/session', {
        method: 'POST',
        body: JSON.stringify(sessionPayload),
        headers: { 'Content-Type': 'application/json' },
      })

      await POST(req)
      expect(mockCookieSet).toHaveBeenCalledWith(
        'aframp.session',
        expect.any(String),
        expect.objectContaining({ secure: true })
      )
    } finally {
      env.NODE_ENV = originalEnv
    }
  })
})

describe('DELETE /api/session', () => {
  it('deletes the session cookie', async () => {
    const res = await DELETE()
    expect(res.status).toBe(200)
    expect(mockCookieDelete).toHaveBeenCalledWith('aframp.session')
  })
})

describe('GET /api/session', () => {
  it('returns null when no cookie is set', async () => {
    mockCookieGet.mockReturnValue(undefined)
    const res = await GET()
    const body = await res.json()
    expect(body).toBeNull()
  })

  it('returns the parsed session when cookie is present', async () => {
    mockCookieGet.mockReturnValue({ value: JSON.stringify(sessionPayload) })
    const res = await GET()
    const body = (await res.json()) as typeof sessionPayload
    expect(body).toEqual(sessionPayload)
  })

  it('returns null when the stored cookie is malformed JSON', async () => {
    mockCookieGet.mockReturnValue({ value: '{not valid json' })
    const res = await GET()
    expect(res.status).toBe(200)
    expect(await res.json()).toBeNull()
  })
})

// #1427 — COOKIE_NAME is computed from NODE_ENV at module load, so
// production behaviour needs a fresh module instance per test.
describe('__Host- cookie prefix (#1427)', () => {
  const originalNodeEnv = process.env.NODE_ENV

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv
    jest.resetModules()
  })

  async function loadRouteInProduction() {
    jest.resetModules()
    process.env.NODE_ENV = 'production'
    return import('../route')
  }

  it('sets the cookie under the __Host- prefix in production', async () => {
    const { POST } = await loadRouteInProduction()
    const req = new NextRequest('http://localhost/api/session', {
      method: 'POST',
      body: JSON.stringify(sessionPayload),
      headers: { 'Content-Type': 'application/json' },
    })

    await POST(req)

    expect(mockCookieSet).toHaveBeenCalledWith(
      '__Host-aframp.session',
      expect.any(String),
      expect.objectContaining({ secure: true, path: '/' })
    )
  })

  it('deletes the legacy cookie after writing the __Host- one in production', async () => {
    const { POST } = await loadRouteInProduction()
    const req = new NextRequest('http://localhost/api/session', {
      method: 'POST',
      body: JSON.stringify(sessionPayload),
      headers: { 'Content-Type': 'application/json' },
    })

    await POST(req)

    expect(mockCookieDelete).toHaveBeenCalledWith('aframp.session')
  })

  it('DELETE clears both the __Host- and legacy cookie names in production', async () => {
    const { DELETE } = await loadRouteInProduction()
    await DELETE()
    expect(mockCookieDelete).toHaveBeenCalledWith('__Host-aframp.session')
    expect(mockCookieDelete).toHaveBeenCalledWith('aframp.session')
  })

  it('GET falls back to the legacy cookie when only it is present (migration window)', async () => {
    const { GET } = await loadRouteInProduction()
    mockCookieGet.mockImplementation((name: string) =>
      name === 'aframp.session' ? { value: JSON.stringify(sessionPayload) } : undefined
    )

    const res = await GET()
    const body = (await res.json()) as typeof sessionPayload
    expect(body).toEqual(sessionPayload)
  })

  it('GET prefers the __Host- cookie over the legacy one when both are present', async () => {
    const { GET } = await loadRouteInProduction()
    const freshPayload = { ...sessionPayload, userId: 'user-fresh' }
    mockCookieGet.mockImplementation((name: string) => {
      if (name === '__Host-aframp.session') return { value: JSON.stringify(freshPayload) }
      if (name === 'aframp.session') return { value: JSON.stringify(sessionPayload) }
      return undefined
    })

    const res = await GET()
    const body = (await res.json()) as typeof sessionPayload
    expect(body).toEqual(freshPayload)
  })
})
