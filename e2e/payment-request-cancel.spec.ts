import { expect, test } from '@playwright/test'

const requestId = 'e2e-payment-request-cancel'
const pendingRequest = {
  id: requestId,
  merchant_id: 'e2e-merchant',
  address: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF',
  network: 'testnet',
  amount_stroops: 10_000_000,
  asset: 'XLM',
  memo: 'E2E-CANCEL',
  status: 'pending',
  expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
  created_at: new Date().toISOString(),
  sep7_uri:
    'web+stellar:pay?destination=GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF&amount=1',
}

const cancelledRequest = {
  ...pendingRequest,
  status: 'cancelled',
}

test('cancels a pending payment request and updates the status', async ({ page }) => {
  // Mock session
  await page.route('**/api/session', (route) =>
    route.fulfill({
      json:
        route.request().method() === 'GET'
          ? { token: 'e2e-token', userId: 'e2e-user', merchantId: 'e2e-merchant' }
          : { ok: true },
    })
  )

  // Mock initial payment request fetch (pending)
  let requestState = { ...pendingRequest }
  await page.route(`**/backend/payment-requests/${requestId}`, (route) => {
    route.fulfill({ status: 200, json: requestState })
  })

  // Mock cancel endpoint
  await page.route(`**/backend/payment-requests/${requestId}/cancel`, (route) => {
    if (route.request().method() === 'POST') {
      requestState = { ...cancelledRequest }
      route.fulfill({ status: 200, json: cancelledRequest })
    } else {
      route.continue()
    }
  })

  // Navigate to the payment request page
  await page.goto(`/request/${requestId}`)
  await page.waitForLoadState('networkidle')

  // Verify the request is initially pending
  await expect(page.getByRole('heading', { name: /1 XLM/i })).toBeVisible()
  await expect(page.getByRole('button', { name: /cancel request/i })).toBeVisible()

  // Click the cancel button
  await page.getByRole('button', { name: /cancel request/i }).click()

  // Verify the status updates to cancelled
  await expect(page.getByRole('heading', { name: /request cancelled/i })).toBeVisible()
  await expect(page.getByText(/this request for 1 XLM was cancelled/i)).toBeVisible()
  await expect(page.getByRole('button', { name: /cancel request/i })).not.toBeVisible()
})
