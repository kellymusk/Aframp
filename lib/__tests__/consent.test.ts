import {
  CONSENT_STORAGE_KEY,
  isEuUser,
  readConsent,
  stripUrlQuery,
  writeConsent,
} from '@/lib/consent'

describe('isEuUser', () => {
  it('detects EU locales', () => {
    expect(isEuUser('fr-FR', 'UTC')).toBe(true)
    expect(isEuUser('de-DE', 'UTC')).toBe(true)
    expect(isEuUser('en-GB', 'UTC')).toBe(true)
  })

  it('detects EU time zones even with a non-EU locale', () => {
    expect(isEuUser('en-US', 'Europe/Paris')).toBe(true)
    expect(isEuUser('en-NG', 'Europe/Berlin')).toBe(true)
  })

  it('returns false for non-EU visitors', () => {
    expect(isEuUser('en-US', 'America/New_York')).toBe(false)
    expect(isEuUser('en-NG', 'Africa/Lagos')).toBe(false)
    expect(isEuUser(undefined, undefined)).toBe(false)
  })
})

describe('consent storage', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('round-trips a choice', () => {
    expect(readConsent()).toBeNull()
    writeConsent('granted')
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBe('granted')
    expect(readConsent()).toBe('granted')
    writeConsent('denied')
    expect(readConsent()).toBe('denied')
  })

  it('ignores invalid stored values', () => {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, 'maybe')
    expect(readConsent()).toBeNull()
  })

  it('survives storage errors', () => {
    const getItem = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const setItem = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(readConsent()).toBeNull()
    expect(() => writeConsent('granted')).not.toThrow()
    getItem.mockRestore()
    setItem.mockRestore()
  })
})

describe('stripUrlQuery', () => {
  it('removes query strings and fragments so PII never leaves the browser', () => {
    expect(
      stripUrlQuery({ type: 'pageview' as const, url: '/wallet?email=a@b.com#token=abc' })
    ).toEqual({ type: 'pageview', url: '/wallet' })
  })

  it('leaves clean URLs unchanged', () => {
    expect(stripUrlQuery({ type: 'pageview' as const, url: '/wallet' })).toEqual({
      type: 'pageview',
      url: '/wallet',
    })
  })
})
