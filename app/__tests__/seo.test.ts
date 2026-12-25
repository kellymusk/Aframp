import robots from '../robots'
import sitemap from '../sitemap'
import { metadata as rootMetadata } from '../layout'
import { metadata as appMetadata } from '../(app)/layout'
import { metadata as loginMetadata } from '../login/layout'
import { metadata as signupMetadata } from '../signup/layout'
import { metadata as verifyMetadata } from '../verify/layout'
import { metadata as forgotPasswordMetadata } from '../forgot-password/layout'
import { metadata as homeMetadata } from '../(app)/home/layout'
import { metadata as chargeMetadata } from '../(app)/charge/layout'
import { metadata as sendMetadata } from '../(app)/send/layout'
import { metadata as walletMetadata } from '../(app)/wallet/layout'
import { metadata as withdrawMetadata } from '../(app)/withdraw/layout'
import { metadata as transactionsMetadata } from '../(app)/transactions/layout'
import { metadata as remittancesMetadata } from '../(app)/remittances/layout'
import { metadata as settingsMetadata } from '../(app)/settings/layout'
import { metadata as apiKeysMetadata } from '../(app)/settings/api-keys/layout'
import { metadata as auditLogMetadata } from '../(app)/settings/audit-log/layout'

describe('robots.txt', () => {
  it('lets crawlers see the public pages and keeps them out of the dashboard', () => {
    const { rules, sitemap: sitemapUrl } = robots()
    const rule = Array.isArray(rules) ? rules[0] : rules
    expect(rule.allow).toEqual(expect.arrayContaining(['/', '/login', '/signup']))
    expect(rule.disallow).toEqual(expect.arrayContaining(['/home', '/admin', '/withdraw']))
    expect(sitemapUrl).toMatch(/\/sitemap\.xml$/)
  })
})

describe('sitemap.xml', () => {
  it('lists only public pages, home first', () => {
    const entries = sitemap()
    expect(entries.map((entry) => new URL(entry.url).pathname)).toEqual([
      '/',
      '/landing',
      '/login',
      '/signup',
    ])
    expect(entries[0]!.priority).toBe(1)
  })
})

describe('site URL', () => {
  const original = process.env.NEXT_PUBLIC_SITE_URL

  afterEach(() => {
    process.env.NEXT_PUBLIC_SITE_URL = original
    jest.resetModules()
  })

  it('uses NEXT_PUBLIC_SITE_URL without a trailing slash', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://pay.example.com/'
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { SITE_URL } = require('@/lib/site-url') as typeof import('@/lib/site-url')
      expect(SITE_URL).toBe('https://pay.example.com')
    })
  })
})

describe('dashboard layout metadata', () => {
  it('keeps signed-in pages out of search results', () => {
    expect(appMetadata.robots).toEqual({ index: false, follow: false })
  })
})

describe('root layout metadata', () => {
  it('defines a %s · Aframp title template and an Aframp default title', () => {
    expect(rootMetadata.title).toEqual(
      expect.objectContaining({
        template: '%s · Aframp',
        default: expect.stringMatching(/^Aframp/),
      })
    )
  })
})

describe('route layout metadata', () => {
  it.each([
    ['login', loginMetadata, 'Log in'],
    ['signup', signupMetadata, 'Sign up'],
    ['verify', verifyMetadata, 'Verify'],
    ['forgot-password', forgotPasswordMetadata, 'Forgot password'],
    ['home', homeMetadata, 'Home'],
    ['charge', chargeMetadata, 'Charge'],
    ['send', sendMetadata, 'Send'],
    ['wallet', walletMetadata, 'Wallet'],
    ['withdraw', withdrawMetadata, 'Withdraw'],
    ['transactions', transactionsMetadata, 'Transactions'],
    ['remittances', remittancesMetadata, 'Remittances'],
    ['settings', settingsMetadata, 'Settings'],
    ['settings/api-keys', apiKeysMetadata, 'API keys'],
    ['settings/audit-log', auditLogMetadata, 'Audit log'],
  ])('%s exports a distinct short title', (_route, metadata, expectedTitle) => {
    expect(metadata.title).toBe(expectedTitle)
  })
})
