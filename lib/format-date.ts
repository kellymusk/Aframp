/**
 * The one date format the app uses for timestamps: "2 Oct 2026, 09:13",
 * day-first as Nigerian users expect, never the US "10/2/2026".
 */
import { APP_LOCALE } from '@/lib/locale'

const DATE_TIME = new Intl.DateTimeFormat(APP_LOCALE, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

const DATE_ONLY = new Intl.DateTimeFormat(APP_LOCALE, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

function format(
  formatter: Intl.DateTimeFormat,
  value: string | number | Date | null | undefined,
): string {
  // A missing or malformed timestamp shouldn't crash a whole list.
  if (value === null || value === undefined || value === '') return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : formatter.format(date)
}

export function formatDateTime(value: string | number | Date | null | undefined): string {
  return format(DATE_TIME, value)
}

export function formatDate(value: string | number | Date | null | undefined): string {
  return format(DATE_ONLY, value)
}