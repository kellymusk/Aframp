import { render, screen } from '@testing-library/react'
import NotFound from '../not-found'

const cookieValues = new Map<string, string>()

jest.mock('next/headers', () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) => {
        const value = cookieValues.get(name)
        return value === undefined ? undefined : { name, value }
      },
    }),
}))

beforeEach(() => {
  cookieValues.clear()
})

async function renderNotFound() {
  render(await NotFound())
}

describe('NotFound', () => {
  it('links back to the landing page when signed out', async () => {
    await renderNotFound()

    expect(screen.getByRole('link', { name: 'Back to start' })).toHaveAttribute('href', '/')
  })

  it('links back to the dashboard when the session cookie is present', async () => {
    cookieValues.set('aframp.session', JSON.stringify({ token: 'jwt-token' }))

    await renderNotFound()

    expect(screen.getByRole('link', { name: 'Back to start' })).toHaveAttribute('href', '/home')
  })

  // #1427 — the cookie name read is computed from NODE_ENV at module load,
  // so the __Host- behavior needs a fresh module instance (see
  // app/api/session/__tests__/route.test.ts for the same pattern).
  describe('__Host- cookie prefix in production (#1427)', () => {
    const originalNodeEnv = process.env.NODE_ENV

    afterEach(() => {
      process.env.NODE_ENV = originalNodeEnv
      jest.resetModules()
    })

    async function loadNotFoundInProduction() {
      jest.resetModules()
      process.env.NODE_ENV = 'production'
      return (await import('../not-found')).default
    }

    it('links back to the dashboard for the __Host- cookie name', async () => {
      cookieValues.set('__Host-aframp.session', JSON.stringify({ token: 'jwt-token' }))
      const ProdNotFound = await loadNotFoundInProduction()

      render(await ProdNotFound())

      expect(screen.getByRole('link', { name: 'Back to start' })).toHaveAttribute('href', '/home')
    })

    it('still falls back to the legacy cookie name (migration window)', async () => {
      cookieValues.set('aframp.session', JSON.stringify({ token: 'jwt-token' }))
      const ProdNotFound = await loadNotFoundInProduction()

      render(await ProdNotFound())

      expect(screen.getByRole('link', { name: 'Back to start' })).toHaveAttribute('href', '/home')
    })
  })
})
