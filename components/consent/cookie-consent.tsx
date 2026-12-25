'use client'

import { Button } from '@/components/ui/button'

interface CookieConsentBannerProps {
  onAccept: () => void
  onReject: () => void
}

/**
 * GDPR cookie banner shown to EU/EEA/UK visitors until they make a choice.
 * Analytics only load after the visitor accepts.
 */
export function CookieConsentBanner({ onAccept, onReject }: CookieConsentBannerProps) {
  return (
    <div
      role="region"
      aria-label="Cookie consent"
      className="border-border bg-background fixed inset-x-0 bottom-0 z-50 border-t p-4 shadow-lg sm:p-5"
    >
      <div className="mx-auto flex max-w-3xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm">
          We use cookies to understand how Aframp is used and to improve performance. You can accept
          analytics cookies or continue with essential cookies only.
        </p>
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" size="sm" onClick={onReject}>
            Reject non-essential
          </Button>
          <Button size="sm" onClick={onAccept}>
            Accept all
          </Button>
        </div>
      </div>
    </div>
  )
}
