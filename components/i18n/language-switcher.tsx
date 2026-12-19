'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { Languages } from 'lucide-react'

import { LOCALE_COOKIE, isLocale, locales, type Locale } from '@/i18n/config'

const LOCALE_LABELS: Record<Locale, string> = {
  en: 'English',
  fr: 'Français',
}

/**
 * Language selector shown in the app navigation. It stores the choice in the
 * `NEXT_LOCALE` cookie (read by the server layout) and refreshes the route so
 * all server and client components switch locale together.
 */
export function LanguageSwitcher() {
  const t = useTranslations('nav')
  const locale = useLocale()
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  function changeLocale(next: string) {
    if (!isLocale(next) || next === locale) return
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
    document.documentElement.lang = next
    startTransition(() => router.refresh())
  }

  return (
    <label className="text-dim hover:bg-raised flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors">
      <Languages className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span className="sr-only">{t('language')}</span>
      <select
        aria-label={t('language')}
        value={locale}
        disabled={isPending}
        onChange={(event) => changeLocale(event.target.value)}
        className="bg-transparent text-sm text-inherit outline-none"
      >
        {locales.map((code) => (
          <option key={code} value={code} className="text-black">
            {LOCALE_LABELS[code]}
          </option>
        ))}
      </select>
    </label>
  )
}
