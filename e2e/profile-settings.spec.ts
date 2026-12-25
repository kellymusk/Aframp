import { expect, test } from '@playwright/test'
import { guardBackendRequests, mockApiSession, mockSignedInUser } from './mock-auth'

test('updates profile name and requests an email change', async ({ page }) => {
  guardBackendRequests(page)
  mockApiSession(page)
  const me = mockSignedInUser(page)

  await page.route('**/backend/me/email', (route) =>
    route.fulfill({ status: 202, json: { message: 'Verification email sent' } })
  )
  await page.route('**/backend/sessions', (route) =>
    route.fulfill({
      json: [
        {
          id: 'e2e-session',
          device: 'E2E Browser',
          ip: '127.0.0.1',
          created_at: '2026-01-01T00:00:00Z',
          last_seen_at: '2026-01-01T00:00:00Z',
          current: true,
        },
      ],
    })
  )
  await page.route('**/backend/push/status', (route) => route.fulfill({ json: { enabled: false } }))

  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(page.getByText(me.email)).toBeVisible()

  await page.getByLabel('Your name').fill('E2E Updated')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Profile updated successfully.')).toBeVisible()
  await expect(page.getByLabel('Your name')).toHaveValue('E2E Updated')

  await page.getByLabel('Current email').fill('updated-e2e@example.com')
  await page.getByRole('button', { name: 'Change email' }).click()
  await expect(page.getByText(/verification email has been sent/i)).toContainText(
    'updated-e2e@example.com'
  )
})
