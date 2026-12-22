import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { VercelAnalytics } from '@/components/analytics/vercel-analytics'
import { CONSENT_STORAGE_KEY } from '@/lib/consent'

jest.mock('@vercel/analytics/next', () => ({
  Analytics: ({ beforeSend }: { beforeSend?: (event: { url: string }) => unknown }) => {
    beforeSend?.({ url: '/wallet?email=secret@example.com' })
    return <div data-testid="vercel-analytics" />
  },
}))

jest.mock('@vercel/speed-insights/next', () => ({
  SpeedInsights: () => <div data-testid="vercel-speed-insights" />,
}))

function setLocale(locale: string) {
  Object.defineProperty(window.navigator, 'language', {
    value: locale,
    configurable: true,
  })
}

describe('VercelAnalytics', () => {
  beforeEach(() => {
    window.localStorage.clear()
    setLocale('en-US')
  })

  it('shows the consent banner to EU visitors and loads analytics only after accept', async () => {
    const user = userEvent.setup()
    setLocale('fr-FR')

    render(<VercelAnalytics />)

    const banner = await screen.findByRole('region', { name: /cookie consent/i })
    expect(banner).toBeInTheDocument()
    expect(screen.queryByTestId('vercel-analytics')).not.toBeInTheDocument()
    expect(screen.queryByTestId('vercel-speed-insights')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /accept all/i }))

    expect(screen.getByTestId('vercel-analytics')).toBeInTheDocument()
    expect(screen.getByTestId('vercel-speed-insights')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /cookie consent/i })).not.toBeInTheDocument()
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBe('granted')
  })

  it('keeps analytics off when an EU visitor rejects non-essential cookies', async () => {
    const user = userEvent.setup()
    setLocale('de-DE')

    render(<VercelAnalytics />)

    await user.click(await screen.findByRole('button', { name: /reject non-essential/i }))

    expect(screen.queryByTestId('vercel-analytics')).not.toBeInTheDocument()
    expect(screen.queryByTestId('vercel-speed-insights')).not.toBeInTheDocument()
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBe('denied')
  })

  it('loads analytics for non-EU visitors without a banner', async () => {
    render(<VercelAnalytics />)

    await waitFor(() => {
      expect(screen.getByTestId('vercel-analytics')).toBeInTheDocument()
    })
    expect(screen.getByTestId('vercel-speed-insights')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /cookie consent/i })).not.toBeInTheDocument()
  })

  it('does not show the banner again after a stored choice', async () => {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, 'granted')
    setLocale('fr-FR')

    render(<VercelAnalytics />)

    await waitFor(() => {
      expect(screen.getByTestId('vercel-analytics')).toBeInTheDocument()
    })
    expect(screen.queryByRole('region', { name: /cookie consent/i })).not.toBeInTheDocument()
  })
})
