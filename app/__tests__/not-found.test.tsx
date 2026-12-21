import { renderToStaticMarkup } from 'react-dom/server'
import NotFound from '../not-found'

const mockCookieGet = jest.fn()

jest.mock('next/headers', () => ({
  cookies: jest.fn(() => Promise.resolve({ get: mockCookieGet })),
}))

beforeEach(() => {
  mockCookieGet.mockReset()
})

async function renderNotFound() {
  return renderToStaticMarkup(await NotFound())
}

describe('NotFound', () => {
  it('links signed-out visitors back to the landing page', async () => {
    mockCookieGet.mockReturnValue(undefined)

    const html = await renderNotFound()

    expect(html).toContain('href="/"')
    expect(html).not.toContain('href="/home"')
  })

  it('links a signed-in merchant back to the dashboard', async () => {
    mockCookieGet.mockReturnValue({
      value: JSON.stringify({ token: 'jwt-token', userId: 'user-1', merchantId: null }),
    })

    const html = await renderNotFound()

    expect(html).toContain('href="/home"')
  })

  it('treats a malformed cookie value as signed-out', async () => {
    mockCookieGet.mockReturnValue({ value: 'not json' })

    const html = await renderNotFound()

    expect(html).toContain('href="/"')
    expect(html).not.toContain('href="/home"')
  })

  it('treats a cookie payload with no token as signed-out', async () => {
    mockCookieGet.mockReturnValue({ value: JSON.stringify({ userId: 'user-1' }) })

    const html = await renderNotFound()

    expect(html).toContain('href="/"')
    expect(html).not.toContain('href="/home"')
  })
})
