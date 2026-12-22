import { expect, test } from '@playwright/test'
import { E2E_EMAIL, guardBackendRequests, mockApiSession } from './mock-auth'

test('completes password reset and signs in with the new password', async ({ page }) => {
  guardBackendRequests(page)
  const session = mockApiSession(page, false)
  const resetCode = '123456'
  const newPassword = 'E2e-Reset-Password!'

  await page.route('**/backend/password-reset', (route) =>
    route.fulfill({
      status: 200,
      json: { challenge_id: 'e2e-reset-challenge', expires_in_secs: 600 },
    })
  )
  await page.route('**/backend/password-reset/confirm', async (route) => {
    const body = route.request().postDataJSON() as {
      challenge_id: string
      code: string
      new_password: string
    }
    expect(body).toEqual({
      challenge_id: 'e2e-reset-challenge',
      code: resetCode,
      new_password: newPassword,
    })
    await route.fulfill({ status: 200, json: { ok: true } })
  })
  await page.route('**/backend/login', (route) =>
    route.fulfill({
      status: 200,
      json: {
        token: 'e2e-token',
        user_id: 'e2e-user',
        merchant_id: 'e2e-merchant',
      },
    })
  )
  await page.route('**/backend/me', (route) =>
    route.fulfill({
      json: {
        id: 'e2e-user',
        user_id: 'e2e-user',
        email: E2E_EMAIL,
        name: 'E2E',
        merchant_id: 'e2e-merchant',
        kyc_status: 'approved',
        is_admin: false,
      },
    })
  )
  await page.route('**/backend/balance', (route) => route.fulfill({ json: [] }))
  await page.route('**/backend/transactions*', (route) => route.fulfill({ json: [] }))
  await page.route('**/backend/payment-requests*', (route) => route.fulfill({ json: [] }))

  await page.goto('/forgot-password')
  await page.getByLabel('Email').fill(E2E_EMAIL)
  await page.getByRole('button', { name: 'Send code' }).click()
  await expect(page.getByText(/we've texted a code/i)).toBeVisible()

  await page.getByLabel('6-digit code').fill(resetCode)
  await page.getByLabel('New password', { exact: true }).fill(newPassword)
  await page.getByLabel('Confirm new password').fill(newPassword)
  await page.getByRole('button', { name: 'Update password' }).click()
  await expect(page.getByRole('heading', { name: 'Password updated' })).toBeVisible()

  await page.getByRole('link', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel('Email').fill(E2E_EMAIL)
  await page.getByLabel('Password', { exact: true }).fill(newPassword)
  await page.getByRole('button', { name: 'Sign in' }).click()

  await expect(page).toHaveURL(/\/home$/)
  await expect(page.getByRole('heading', { name: 'Home' })).toBeVisible()
  session.authenticate()
})
