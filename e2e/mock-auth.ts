import type { Page, Route } from '@playwright/test'

export const E2E_EMAIL = 'merchant@example.com'
export const E2E_TOKEN = 'e2e-token'

export function guardBackendRequests(page: Page) {
  page.route('**/backend/**', (route: Route) =>
    route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({
        error: `Unexpected backend request: ${route.request().method()} ${route.request().url()}`,
      }),
    })
  )
}

export function mockApiSession(page: Page, initialAuthenticated = true) {
  let authenticated = initialAuthenticated
  page.route('**/api/session', (route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({
        json: authenticated
          ? { token: E2E_TOKEN, userId: 'e2e-user', merchantId: 'e2e-merchant' }
          : null,
      })
    }
    if (route.request().method() === 'DELETE') {
      authenticated = false
      return route.fulfill({ json: { ok: true } })
    }
    authenticated = true
    return route.fulfill({ json: { ok: true } })
  })
  return {
    authenticate() {
      authenticated = true
    },
  }
}

export function mockSignedInUser(page: Page, name = 'E2E') {
  const me = {
    id: 'e2e-user',
    user_id: 'e2e-user',
    email: E2E_EMAIL,
    name,
    merchant_name: 'E2E Merchant',
    merchant_id: 'e2e-merchant',
    kyc_status: 'approved',
    is_admin: false,
  }

  page.route('**/backend/me', (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { name?: string; merchant_name?: string }
      if (body.name !== undefined) me.name = body.name
      if (body.merchant_name !== undefined) me.merchant_name = body.merchant_name
    }
    return route.fulfill({ json: me })
  })
  page.route('**/backend/transactions*', (route) => route.fulfill({ json: [] }))
  page.route('**/backend/payment-requests*', (route) => route.fulfill({ json: [] }))

  return me
}
