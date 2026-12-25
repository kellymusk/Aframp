import { expect, test } from '@playwright/test'

test('shows offline banner when going offline and hides it when back online', async ({
  page,
  context,
}) => {
  // Mock session
  await page.route('**/api/session', (route) =>
    route.fulfill({
      json:
        route.request().method() === 'GET'
          ? { token: 'e2e-token', userId: 'e2e-user', merchantId: 'e2e-merchant' }
          : { ok: true },
    })
  )

  // Mock backend endpoints for the home dashboard
  await page.route('**/backend/balance', (route) => route.fulfill({ json: [] }))
  await page.route('**/backend/transactions*', (route) => route.fulfill({ json: [] }))
  await page.route('**/backend/payment-requests*', (route) => route.fulfill({ json: [] }))

  // Navigate to the home page
  await page.goto('/home')
  await page.waitForLoadState('networkidle')

  // Verify the page loaded correctly
  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible()

  // Verify no offline banner is shown initially
  await expect(page.getByRole('status', { name: /offline/i })).not.toBeVisible()

  // Simulate going offline
  await context.setOffline(true)

  // Verify the offline banner appears
  await expect(page.getByRole('status')).toBeVisible()

  // Simulate coming back online
  await context.setOffline(false)

  // Verify the offline banner disappears
  await expect(page.getByRole('status')).not.toBeVisible()
})
