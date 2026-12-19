'use client'

import { useEffect, useState } from 'react'
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { CookieConsentBanner } from '@/components/consent/cookie-consent'
import {
  isEuUser,
  readConsent,
  stripUrlQuery,
  writeConsent,
  type ConsentChoice,
} from '@/lib/consent'

/**
 * Loads Vercel Analytics and Speed Insights only when the visitor is allowed
 * to be tracked, and shows the GDPR cookie banner to EU visitors until they
 * choose. Query strings are stripped from every event so no PII leaves the
 * page.
 */
export function VercelAnalytics() {
  const [consent, setConsent] = useState<ConsentChoice | null>(null)
  const [showBanner, setShowBanner] = useState(false)

  useEffect(() => {
    const stored = readConsent()
    if (stored) {
      setConsent(stored)
      return
    }
    if (isEuUser()) {
      setShowBanner(true)
      return
    }
    // Visitors outside the EU/EEA/UK are opted in by default; they can still
    // reject from a future settings control.
    setConsent('granted')
  }, [])

  function choose(choice: ConsentChoice) {
    writeConsent(choice)
    setConsent(choice)
    setShowBanner(false)
  }

  return (
    <>
      {consent === 'granted' && (
        <>
          <Analytics beforeSend={stripUrlQuery} />
          <SpeedInsights beforeSend={stripUrlQuery} />
        </>
      )}
      {showBanner && (
        <CookieConsentBanner onAccept={() => choose('granted')} onReject={() => choose('denied')} />
      )}
    </>
  )
}
