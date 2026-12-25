export type ConsentChoice = 'granted' | 'denied'

export const CONSENT_STORAGE_KEY = 'aframp-cookie-consent'

/**
 * EU/EEA member states plus the UK (UK GDPR), whose visitors must opt in
 * before non-essential analytics cookies are set.
 */
const EU_COUNTRY_CODES = new Set([
  'AT',
  'BE',
  'BG',
  'HR',
  'CY',
  'CZ',
  'DK',
  'EE',
  'FI',
  'FR',
  'DE',
  'GR',
  'HU',
  'IE',
  'IT',
  'LV',
  'LT',
  'LU',
  'MT',
  'NL',
  'PL',
  'PT',
  'RO',
  'SK',
  'SI',
  'ES',
  'SE',
  // EEA and UK
  'IS',
  'LI',
  'NO',
  'GB',
])

/** IANA time zones that fall inside the EU/EEA/UK. */
const EU_TIMEZONES = new Set([
  'Europe/Amsterdam',
  'Europe/Andorra',
  'Europe/Athens',
  'Europe/Belfast',
  'Europe/Belgrade',
  'Europe/Berlin',
  'Europe/Bratislava',
  'Europe/Brussels',
  'Europe/Bucharest',
  'Europe/Budapest',
  'Europe/Copenhagen',
  'Europe/Dublin',
  'Europe/Gibraltar',
  'Europe/Guernsey',
  'Europe/Helsinki',
  'Europe/Isle_of_Man',
  'Europe/Jersey',
  'Europe/Kaliningrad',
  'Europe/Kyiv',
  'Europe/Lisbon',
  'Europe/Ljubljana',
  'Europe/London',
  'Europe/Luxembourg',
  'Europe/Madrid',
  'Europe/Malta',
  'Europe/Mariehamn',
  'Europe/Monaco',
  'Europe/Oslo',
  'Europe/Paris',
  'Europe/Prague',
  'Europe/Riga',
  'Europe/Rome',
  'Europe/San_Marino',
  'Europe/Sarajevo',
  'Europe/Skopje',
  'Europe/Sofia',
  'Europe/Stockholm',
  'Europe/Tallinn',
  'Europe/Tirane',
  'Europe/Vaduz',
  'Europe/Vatican',
  'Europe/Vienna',
  'Europe/Vilnius',
  'Europe/Warsaw',
  'Europe/Zagreb',
  'Europe/Zurich',
  'Atlantic/Azores',
  'Atlantic/Canary',
  'Atlantic/Faroe',
  'Atlantic/Madeira',
  'Arctic/Longyearbyen',
])

function regionFromLocale(locale: string): string | null {
  try {
    const region = new Intl.Locale(locale).region
    if (region) return region.toUpperCase()
  } catch {
    // Fall back to parsing below for engines without Intl.Locale.
  }
  const parts = locale.replace('_', '-').split('-')
  if (parts.length >= 2 && parts[1].length === 2) return parts[1].toUpperCase()
  return null
}

/**
 * Heuristic check for whether a visitor is subject to EU/EEA/UK cookie
 * consent rules, using their locale and time zone. Both signals are
 * best-effort; the banner is still shown whenever the visitor has not made
 * a choice yet and either signal points to the EU.
 */
export function isEuUser(
  locale: string | undefined = typeof navigator === 'undefined' ? undefined : navigator.language,
  timeZone: string | undefined = (() => {
    if (typeof Intl === 'undefined') return undefined
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone
    } catch {
      return undefined
    }
  })()
): boolean {
  if (locale) {
    const region = regionFromLocale(locale)
    if (region && EU_COUNTRY_CODES.has(region)) return true
  }
  if (timeZone && EU_TIMEZONES.has(timeZone)) return true
  return false
}

export function readConsent(): ConsentChoice | null {
  if (typeof window === 'undefined') return null
  try {
    const value = window.localStorage.getItem(CONSENT_STORAGE_KEY)
    return value === 'granted' || value === 'denied' ? value : null
  } catch {
    return null
  }
}

export function writeConsent(choice: ConsentChoice): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, choice)
  } catch {
    // Storage can be blocked (private mode or disabled cookies); keep the
    // in-memory choice for this page load.
  }
}

/** True when analytics may load: only an explicit grant or a stored grant. */
export function hasAnalyticsConsent(): boolean {
  return readConsent() === 'granted'
}

/**
 * Remove query strings and fragments from a URL before it leaves the browser,
 * so analytics never receives PII such as emails, phone numbers or tokens
 * that may appear in query parameters.
 */
export function stripUrlQuery<T extends { url: string }>(event: T): T {
  const [path] = event.url.split(/[?#]/)
  return { ...event, url: path ?? event.url }
}
