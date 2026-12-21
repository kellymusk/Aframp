import { formatDate, formatDateTime } from '@/lib/format-date'

describe('format-date', () => {
  it('formats timestamps day-first with the year', () => {
    const value = formatDateTime('2026-10-02T09:13:00Z')
    expect(value).toMatch(/2 Oct 2026/)
  })

  it('formats dates without a time', () => {
    expect(formatDate('2026-10-02T09:13:00Z')).toMatch(/^\d{1,2} Oct 2026$/)
  })

  it('shows a dash for a missing or malformed timestamp', () => {
    expect(formatDateTime('')).toBe('—')
    expect(formatDate('not a date')).toBe('—')
  })

  it('handles null and undefined input with the shared fallback', () => {
    expect(formatDateTime(null)).toBe('—')
    expect(formatDateTime(undefined)).toBe('—')
    expect(formatDate(null)).toBe('—')
    expect(formatDate(undefined)).toBe('—')
  })

  it('handles empty strings with the shared fallback', () => {
    expect(formatDateTime('')).toBe('—')
    expect(formatDate('')).toBe('—')
  })

  it('handles malformed dates with the shared fallback', () => {
    expect(formatDateTime('not a date')).toBe('—')
    expect(formatDateTime('2026-13-45T99:99:99Z')).toBe('—')
    expect(formatDate('not a date')).toBe('—')
    expect(formatDate('2026-13-45T99:99:99Z')).toBe('—')
  })

  it('accepts Date instances and timestamps', () => {
    expect(formatDateTime(new Date('2026-10-02T09:13:00Z'))).toMatch(/2 Oct 2026/)
    expect(formatDate(new Date('2026-10-02T09:13:00Z'))).toMatch(/^\d{1,2} Oct 2026$/)
    expect(formatDateTime(Date.parse('2026-10-02T09:13:00Z'))).toMatch(/2 Oct 2026/)
    expect(formatDate(Date.parse('2026-10-02T09:13:00Z'))).toMatch(/^\d{1,2} Oct 2026$/)
  })

  it('uses APP_LOCALE for formatting', () => {
    const expected = new Intl.DateTimeFormat(process.env.APP_LOCALE || 'en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date('2026-10-02T09:13:00Z'))

    expect(formatDate('2026-10-02T09:13:00Z')).toBe(expected)
    expect(formatDateTime('2026-10-02T09:13:00Z')).toContain(expected)
  })
})