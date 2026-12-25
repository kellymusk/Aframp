import { expect, test } from '@playwright/test'
import { guardBackendRequests, mockApiSession, mockSignedInUser } from './mock-auth'

test('adds, uses, and deletes a contact', async ({ page }) => {
  guardBackendRequests(page)
  mockApiSession(page)
  mockSignedInUser(page)
  await page.route('**/backend/balance', (route) => route.fulfill({ json: [] }))
  await page.route('**/backend/remittances*', (route) => route.fulfill({ json: [] }))
  await page.route('**/backend/remittance/estimate*', (route) =>
    route.fulfill({
      json: {
        fee_stroops: 100,
        network_fee_stroops: 100,
        total_stroops: 200,
      },
    })
  )

  const address = `G${'A'.repeat(55)}`
  await page.goto('/contacts')
  await page.evaluate(() => localStorage.removeItem('aframp_contacts'))
  await page.reload()
  await page.getByLabel('Name').fill('London Sister')
  await page.getByLabel('Stellar address').fill(address)
  await page.getByRole('button', { name: 'Add contact' }).click()

  await expect(page.getByText('London Sister', { exact: true }).first()).toBeVisible()
  await page
    .getByRole('link', { name: /London Sister/ })
    .first()
    .click()
  await expect(page).toHaveURL(new RegExp(`/send\\?to=${address}$`))
  await expect(page.getByLabel('Recipient Stellar address')).toHaveValue(address)

  await page.goto('/contacts')
  await expect(page.getByText('London Sister', { exact: true }).first()).toBeVisible()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Delete London Sister' }).click()
  await expect(page.getByText('London Sister', { exact: true })).toBeHidden()
  await expect(page.getByText(/No contacts yet/i)).toBeVisible()
})
