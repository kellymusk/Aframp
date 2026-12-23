import { NextResponse, type NextRequest } from 'next/server'

/**
 * #1430: derives Sentry's CSP-report endpoint from a DSN
 * (`https://<publicKey>@<host>/<projectId>`), without a network round-trip
 * or the full SDK — just the same URL Sentry's own docs give for
 * `report-uri`: `https://<host>/api/<projectId>/security/?sentry_key=<publicKey>`.
 * Returns null for a missing/malformed DSN so the caller can skip the
 * reporting directives entirely rather than send reports nowhere.
 */
function sentryCspReportUri(dsn: string): string | null {
  try {
    const url = new URL(dsn)
    const publicKey = url.username
    const projectId = url.pathname.replace(/^\//, '')
    if (!publicKey || !projectId) return null
    return `${url.protocol}//${url.host}/api/${projectId}/security/?sentry_key=${publicKey}`
  } catch {
    return null
  }
}

/**
 * Per-request CSP nonce proxy (#632, migrated from middleware.ts for Next.js 16).
 *
 * Generates a cryptographically random nonce for every request and embeds it
 * in the Content-Security-Policy header, replacing the broad 'unsafe-inline'
 * directive with 'nonce-{nonce}'. The nonce is forwarded to the page via the
 * `x-nonce` response header so that layout.tsx can read it with `headers()`
 * and apply it to inline <script> and <style> tags.
 *
 * This proxy runs on every non-static, non-API-internal route.
 */
export function proxy(request: NextRequest) {
  // 16 random bytes → 22-character base64url string (no padding).
  const nonceBytes = crypto.getRandomValues(new Uint8Array(16))
  const nonce = Buffer.from(nonceBytes).toString('base64url')

  // React's dev tooling evaluates strings; production stays nonce-only.
  const devEval = process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''

  // #1430: no report-to/report-uri meant blocked scripts or styles failed
  // silently in production. Only added when a DSN is actually configured,
  // so there's never a reporting directive pointed nowhere.
  const sentryDsn = process.env.NEXT_PUBLIC_SENTRY_DSN
  const reportUri = sentryDsn ? sentryCspReportUri(sentryDsn) : null

  const cspDirectives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'${devEval}`,
    `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https://api.coingecko.com https://horizon.stellar.org https://horizon-testnet.stellar.org https://status.stellar.org https://*.sentry.io https://*.ingest.us.sentry.io https://vitals.vercel-insights.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ]
  if (reportUri) {
    // report-uri is the legacy (but still widely supported) directive;
    // report-to is the modern replacement, resolved against the
    // Reporting-Endpoints header set below. Both point at the same URL.
    cspDirectives.push(`report-uri ${reportUri}`, 'report-to csp-endpoint')
  }
  const csp = cspDirectives.join('; ')

  // Next.js reads the nonce from the *request* CSP header to stamp it on its own
  // inline scripts, and layout.tsx reads x-nonce via headers(). Without these
  // the CSP blocks Next's bootstrap scripts and the app never hydrates.
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)
  requestHeaders.set('Content-Security-Policy', csp)

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  })

  response.headers.set('x-nonce', nonce)
  response.headers.set('Content-Security-Policy', csp)
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-Frame-Options', 'DENY')
  response.headers.set('X-XSS-Protection', '1; mode=block')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()')
  // #1428: isolates this browsing context from cross-origin windows/openers
  // and stops other origins from loading this app's own resources. Simple
  // top-level navigation (the Ozow redirect, wallet deep links) is
  // unaffected — only cross-origin window.opener access and cross-origin
  // resource fetches of this app's own pages/assets are restricted.
  response.headers.set('Cross-Origin-Opener-Policy', 'same-origin')
  response.headers.set('Cross-Origin-Resource-Policy', 'same-origin')
  if (reportUri) {
    response.headers.set('Reporting-Endpoints', `csp-endpoint="${reportUri}"`)
  }

  return response
}

export const config = {
  /**
   * Run on all routes except Next.js internals and static file serving.
   * This ensures every HTML page response carries a fresh nonce.
   */
  matcher: ['/((?!_next/static|_next/image|favicon.ico|sw.js|workbox-|manifest).*)'],
}
