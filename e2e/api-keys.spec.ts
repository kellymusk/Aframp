import { expect, test } from '@playwright/test'
import { guardBackendRequests, mockApiSession, mockSignedInUser } from './mock-auth'

test('creates, reveals, and revokes an API key', async ({ page }) => {
  guardBackendRequests(page)
  mockApiSession(page)
  mockSignedInUser(page)

  let keys: Array<{
    id: string
    merchant_id: string
    name: string
    key_preview: string
    scopes: string[]
    expires_at: string | null
    created_at: string
    last_used_at: null
    revoked_at: null | string
  }> = []

  await page.route('**/backend/api-keys', (route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ json: keys })
    }
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as {
        name: string
        scopes: string[]
        expires_at?: string
      }
      const key = {
        id: 'e2e-api-key',
        merchant_id: 'e2e-merchant',
        name: body.name,
        key_preview: 'ak_live_••••••••••••E2E',
        scopes: body.scopes,
        expires_at: body.expires_at ?? null,
        created_at: '2026-01-01T00:00:00Z',
        last_used_at: null,
        revoked_at: null,
      }
      keys = [key]
      return route.fulfill({
        status: 201,
        json: { api_key: key, full_key: 'ak_live_e2e-deterministic-secret' },
      })
    }
    return route.fulfill({ status: 405, json: { error: 'Method not allowed' } })
  })
  await page.route('**/backend/api-keys/e2e-api-key', (route) => {
    keys = keys.map((key) => ({ ...key, revoked_at: '2026-01-02T00:00:00Z' }))
    return route.fulfill({ status: 200, json: { ok: true } })
  })
  await page.route('**/backend/balance', (route) => route.fulfill({ json: [] }))
  await page.route('**/backend/transactions*', (route) => route.fulfill({ json: [] }))

  await page.goto('/settings/api-keys')
  await expect(page.getByRole('heading', { name: 'API Keys' })).toBeVisible()

  await page.getByRole('button', { name: 'New key' }).click()
  await page.getByLabel('Key name').fill('E2E Integration')
  await page.getByRole('button', { name: 'Create key' }).click()

  await expect(page.getByRole('heading', { name: 'Save your API key now' })).toBeVisible()
  await expect(page.locator('#new-key')).toHaveText('ak_live_e2e-deterministic-secret')
  await expect(page.getByText(/only time you'll see the full key/i)).toBeVisible()

  await page.getByRole('checkbox', { name: 'I have copied my key' }).check()
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByText('E2E Integration')).toBeVisible()

  await page.getByRole('button', { name: 'Revoke E2E Integration' }).click()
  await expect(page.getByRole('heading', { name: 'Revoke API key' })).toBeVisible()
  await page.getByRole('button', { name: 'Revoke key' }).click()

  await expect(page.getByText('Revoked', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Revoke E2E Integration' })).toBeHidden()
})
