import { expect, test, type Page } from '@playwright/test'

const session = {
  token: 'e2e-token',
  userId: 'e2e-user',
  merchantId: 'e2e-merchant',
}

const payment = {
  id: 'e2e-payment',
  merchant_id: 'e2e-merchant',
  wallet_id: 'e2e-wallet',
  wallet_address: 'GABCDEF1234567890',
  tx_hash: 'e2e-transaction-hash',
  amount_stroops: 10_000_000,
  asset: 'XLM',
  network: 'testnet',
  status: 'confirmed',
  confirmations: 1,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
}

async function mockSignedInPage(page: Page, isAdmin = false) {
  await page.route('**/api/session', (route) =>
    route.fulfill({
      json: route.request().method() === 'GET' ? session : { ok: true },
    })
  )

  // Keep every backend request offline by default; individual tests override
  // this with the response needed for their flow.
  await page.route('**/backend/**', (route) =>
    route.fulfill({ status: 404, json: { error: 'Unexpected E2E backend request' } })
  )

  await page.route('**/backend/me', (route) =>
    route.fulfill({
      json: {
        user_id: session.userId,
        email: 'e2e@example.com',
        name: 'E2E Merchant',
        is_admin: isAdmin,
        created_at: new Date().toISOString(),
        merchant_id: session.merchantId,
        merchant_name: 'E2E Merchant',
      },
    })
  )
}

test('refunds a confirmed payment from the transactions page', async ({ page }) => {
  await mockSignedInPage(page)

  await page.route('**/backend/transactions?*', (route) => route.fulfill({ json: [payment] }))
  await page.route('**/backend/refunds?*', (route) => route.fulfill({ json: [] }))
  await page.route(`**/backend/payments/${payment.id}/refund`, (route) =>
    route.fulfill({
      status: 201,
      json: {
        id: 'e2e-refund',
        payment_id: payment.id,
        merchant_id: session.merchantId,
        amount_stroops: 5_000_000,
        asset: 'XLM',
        status: 'pending',
        recipient: payment.wallet_address,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    })
  )

  await page.goto('/transactions')
  await expect(page.getByRole('button', { name: 'Refund' })).toBeVisible()
  await page.getByRole('button', { name: 'Refund' }).click()
  await page.getByLabel('Refund amount').fill('0.5')
  await page.getByRole('button', { name: 'Confirm refund' }).click()

  await expect(page.getByText('Refund requested successfully for 0.5 XLM.')).toBeVisible()
  await expect(page.getByRole('status', { name: 'Refund status: pending' })).toBeVisible()
})

test('blocks a non-admin from the admin area', async ({ page }) => {
  await mockSignedInPage(page)
  await page.goto('/admin')

  await expect(page.getByRole('heading', { name: 'Admin access required' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Back to your dashboard' })).toHaveAttribute(
    'href',
    '/home'
  )
})

test('shows the admin overview to an admin', async ({ page }) => {
  await mockSignedInPage(page, true)
  await page.route('**/backend/admin/overview', (route) =>
    route.fulfill({
      json: {
        total_users: 1,
        total_merchants: 1,
        total_wallets: 1,
        balances_by_asset: [],
        payments_by_status: [],
        withdrawals_by_status: [],
        payment_requests_by_status: [],
      },
    })
  )
  await page.goto('/admin')

  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
  await expect(page.getByText('Total users')).toBeVisible()
})

test('signs out and redirects to login when a backend request returns 401', async ({ page }) => {
  await mockSignedInPage(page)
  await page.route('**/backend/logout', (route) => route.fulfill({ json: { ok: true } }))
  await page.route('**/backend/transactions?*', (route) =>
    route.fulfill({ status: 401, json: { error: 'Session expired' } })
  )

  await page.goto('/transactions')

  await expect(page).toHaveURL(/\/login\?next=%2Ftransactions$/)
})

test('lists active sessions and signs out another device', async ({ page }) => {
  await mockSignedInPage(page)
  await page.route('**/backend/sessions', (route) =>
    route.fulfill({
      json: [
        {
          id: 'e2e-current-session',
          device: 'Current browser',
          ip: '192.0.2.1',
          created_at: new Date().toISOString(),
          last_seen_at: new Date().toISOString(),
          current: true,
        },
        {
          id: 'e2e-other-session',
          device: 'Other laptop',
          ip: '192.0.2.2',
          created_at: new Date().toISOString(),
          last_seen_at: new Date().toISOString(),
          current: false,
        },
      ],
    })
  )
  await page.route('**/backend/sessions/e2e-other-session', (route) =>
    route.fulfill({ status: 204 })
  )

  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'Active sessions' })).toBeVisible()
  await page.getByRole('button', { name: 'Sign out Other laptop' }).click()

  await expect(page.getByText('Other laptop')).toHaveCount(0)
  await expect(page.getByText('Current browser')).toBeVisible()
})
