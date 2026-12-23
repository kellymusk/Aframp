/**
 * Tests for the CSP nonce proxy (#632, migrated from middleware.ts).
 *
 * Verifies that:
 *  - Every response carries a Content-Security-Policy header.
 *  - The CSP does NOT contain 'unsafe-inline' for script-src.
 *  - The CSP does NOT contain 'unsafe-inline' for style-src.
 *  - The CSP contains a nonce directive.
 *  - The nonce is forwarded in the x-nonce response header.
 *  - Each request gets a unique nonce.
 */

import { NextRequest } from 'next/server'
import { proxy } from '../proxy'

function makeRequest(path = '/') {
  return new NextRequest(new URL(`http://localhost${path}`))
}

describe('CSP nonce proxy (#632)', () => {
  it('sets a Content-Security-Policy response header', async () => {
    const res = await proxy(makeRequest('/'))
    expect(res.headers.get('content-security-policy')).not.toBeNull()
  })

  it('does NOT include unsafe-inline in script-src', async () => {
    const res = await proxy(makeRequest('/'))
    const csp = res.headers.get('content-security-policy') ?? ''
    // Extract the script-src directive specifically.
    const scriptSrc = csp.split(';').find((d) => d.trim().startsWith('script-src'))
    expect(scriptSrc).toBeDefined()
    expect(scriptSrc).not.toContain('unsafe-inline')
  })

  it('includes a nonce in script-src', async () => {
    const res = await proxy(makeRequest('/'))
    const csp = res.headers.get('content-security-policy') ?? ''
    const scriptSrc = csp.split(';').find((d) => d.trim().startsWith('script-src'))
    expect(scriptSrc).toMatch(/'nonce-[A-Za-z0-9_-]+'/)
  })

  it('does NOT include unsafe-inline in style-src', async () => {
    const res = await proxy(makeRequest('/'))
    const csp = res.headers.get('content-security-policy') ?? ''
    const styleSrc = csp.split(';').find((d) => d.trim().startsWith('style-src'))
    expect(styleSrc).toBeDefined()
    expect(styleSrc).not.toContain('unsafe-inline')
  })

  it('includes the same nonce in style-src', async () => {
    const res = await proxy(makeRequest('/'))
    const nonce = res.headers.get('x-nonce') ?? ''
    const csp = res.headers.get('content-security-policy') ?? ''
    const styleSrc = csp.split(';').find((d) => d.trim().startsWith('style-src'))
    expect(styleSrc).toContain(`'nonce-${nonce}'`)
  })

  it('forwards the nonce in the x-nonce response header', async () => {
    const res = await proxy(makeRequest('/'))
    const nonce = res.headers.get('x-nonce')
    expect(nonce).toBeTruthy()
    // Nonce must be a non-empty base64url string.
    expect(nonce).toMatch(/^[A-Za-z0-9_-]+$/)
  })

  it('nonce in x-nonce matches nonce in CSP script-src', async () => {
    const res = await proxy(makeRequest('/'))
    const nonce = res.headers.get('x-nonce') ?? ''
    const csp = res.headers.get('content-security-policy') ?? ''
    expect(csp).toContain(`'nonce-${nonce}'`)
  })

  it('generates a unique nonce per request', async () => {
    const [res1, res2] = await Promise.all([
      proxy(makeRequest('/')),
      proxy(makeRequest('/dashboard')),
    ])
    const nonce1 = res1.headers.get('x-nonce')
    const nonce2 = res2.headers.get('x-nonce')
    expect(nonce1).not.toBe(nonce2)
  })

  it('still sets other security headers', async () => {
    const res = await proxy(makeRequest('/'))
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(res.headers.get('x-frame-options')).toBe('DENY')
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin')
  })

  it('allows same-origin camera access for the QR scanner (#636)', async () => {
    const res = await proxy(makeRequest('/'))
    const policy = res.headers.get('permissions-policy') ?? ''
    expect(policy).toContain('camera=(self)')
    expect(policy).not.toContain('camera=()')
  })

  // #1428
  it('sets Cross-Origin-Opener-Policy and Cross-Origin-Resource-Policy to same-origin', async () => {
    const res = await proxy(makeRequest('/'))
    expect(res.headers.get('cross-origin-opener-policy')).toBe('same-origin')
    expect(res.headers.get('cross-origin-resource-policy')).toBe('same-origin')
  })

  // #1430
  describe('CSP violation reporting', () => {
    const originalDsn = process.env.NEXT_PUBLIC_SENTRY_DSN

    afterEach(() => {
      if (originalDsn === undefined) delete process.env.NEXT_PUBLIC_SENTRY_DSN
      else process.env.NEXT_PUBLIC_SENTRY_DSN = originalDsn
    })

    it('adds no reporting directive or header when no DSN is set', async () => {
      delete process.env.NEXT_PUBLIC_SENTRY_DSN
      const res = await proxy(makeRequest('/'))
      const csp = res.headers.get('content-security-policy') ?? ''
      expect(csp).not.toContain('report-uri')
      expect(csp).not.toContain('report-to')
      expect(res.headers.get('reporting-endpoints')).toBeNull()
    })

    it('adds report-uri, report-to, and a matching Reporting-Endpoints header when a DSN is set', async () => {
      process.env.NEXT_PUBLIC_SENTRY_DSN = 'https://abc123@o456.ingest.sentry.io/789'
      const res = await proxy(makeRequest('/'))
      const csp = res.headers.get('content-security-policy') ?? ''
      const expectedUri = 'https://o456.ingest.sentry.io/api/789/security/?sentry_key=abc123'

      expect(csp).toContain(`report-uri ${expectedUri}`)
      expect(csp).toContain('report-to csp-endpoint')
      expect(res.headers.get('reporting-endpoints')).toBe(`csp-endpoint="${expectedUri}"`)
    })

    it('adds no reporting directive when the DSN is malformed', async () => {
      process.env.NEXT_PUBLIC_SENTRY_DSN = 'not-a-valid-dsn'
      const res = await proxy(makeRequest('/'))
      const csp = res.headers.get('content-security-policy') ?? ''
      expect(csp).not.toContain('report-uri')
      expect(res.headers.get('reporting-endpoints')).toBeNull()
    })
  })
})
