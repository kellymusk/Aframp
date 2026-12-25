import { Suspense } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import PaymentRequestPage from '../page'
import { api, ApiError, type PaymentRequest } from '@/lib/api'

const POLL_INTERVAL_MS = 3000

jest.mock('@/lib/api', () => ({
  api: {
    getPaymentRequest: jest.fn(),
  },
  ApiError: class extends Error {
    constructor(
      message: string,
      public status: number
    ) {
      super(message)
      this.name = 'ApiError'
    }
  },
}))

jest.mock('react-qr-code', () => ({
  __esModule: true,
  default: ({ value }: { value: string }) => <div data-testid="qr-code">{value}</div>,
}))

const mockGetPaymentRequest = api.getPaymentRequest as jest.Mock

function pendingRequest(overrides: Partial<PaymentRequest> = {}): PaymentRequest {
  return {
    id: 'req_123',
    merchant_id: 'merchant-1',
    address: 'GTEST123',
    network: 'stellar',
    amount_stroops: 25000000n,
    asset: 'XLM',
    memo: 'memo',
    status: 'pending',
    expires_at: new Date(Date.now() + 600_000).toISOString(),
    created_at: new Date().toISOString(),
    sep7_uri: 'web+stellar:pay?destination=GTEST123&amount=2.5',
    ...overrides,
  }
}

const networkError = () => new ApiError('offline', 0)

/** The page unwraps `params` with React's use(), which suspends on first render. */
async function renderPage() {
  await act(async () => {
    render(
      <Suspense fallback={null}>
        <PaymentRequestPage params={Promise.resolve({ id: 'req_123' })} />
      </Suspense>
    )
    await Promise.resolve()
  })
}

async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms)
    await Promise.resolve()
  })
}

describe('PaymentRequestPage merchant name', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    mockGetPaymentRequest.mockReset()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('shows which merchant is being paid', async () => {
    mockGetPaymentRequest.mockResolvedValue(pendingRequest({ merchant_name: 'Ada Stores' }))
    await renderPage()

    expect(screen.getByText('Paying Ada Stores')).toBeInTheDocument()
  })

  it('omits the merchant line when the backend sends no name', async () => {
    mockGetPaymentRequest.mockResolvedValue(pendingRequest({ merchant_name: null }))
    await renderPage()

    expect(screen.queryByText(/^Paying /)).not.toBeInTheDocument()
  })
})

describe('PaymentRequestPage polling', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    mockGetPaymentRequest.mockReset()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('stops polling after 3 consecutive network errors and shows a retry button', async () => {
    mockGetPaymentRequest.mockRejectedValue(networkError())

    await renderPage()
    // Backoff: 6s after the first failure, 12s after the second.
    await advance(POLL_INTERVAL_MS)
    expect(mockGetPaymentRequest).toHaveBeenCalledTimes(1)
    await advance(POLL_INTERVAL_MS)
    expect(mockGetPaymentRequest).toHaveBeenCalledTimes(2)
    await advance(POLL_INTERVAL_MS * 4)

    expect(mockGetPaymentRequest).toHaveBeenCalledTimes(3)

    // Polling has stopped: no further calls even after more intervals.
    await advance(POLL_INTERVAL_MS * 5)
    expect(mockGetPaymentRequest).toHaveBeenCalledTimes(3)

    expect(screen.getByRole('button', { name: /try again|retry/i })).toBeInTheDocument()
  })

  it('resets the error counter after a successful load', async () => {
    mockGetPaymentRequest
      .mockRejectedValueOnce(networkError())
      .mockRejectedValueOnce(networkError())
      .mockResolvedValueOnce(pendingRequest())
      .mockRejectedValueOnce(networkError())
      .mockRejectedValueOnce(networkError())
      .mockResolvedValue(pendingRequest())

    await renderPage()
    // fail → 6s, fail → 12s, ok → 3s, fail → 6s (counter was reset), fail → 12s
    for (const ms of [6000, 12000, 3000, 6000, 12000]) await advance(ms)

    // Two failures, a success, two more failures, then success: never three in a row,
    // so polling is still running.
    expect(mockGetPaymentRequest).toHaveBeenCalledTimes(6)
    await advance(POLL_INTERVAL_MS)
    expect(mockGetPaymentRequest).toHaveBeenCalledTimes(7)
  })

  describe('tab visibility', () => {
    let hidden = false

    beforeAll(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
    })

    afterEach(() => {
      hidden = false
    })

    async function setHidden(value: boolean) {
      hidden = value
      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange'))
        await Promise.resolve()
      })
    }

    it('pauses polling while the tab is hidden', async () => {
      mockGetPaymentRequest.mockResolvedValue(pendingRequest())

      await renderPage()
      expect(mockGetPaymentRequest).toHaveBeenCalledTimes(1)

      await setHidden(true)
      await advance(POLL_INTERVAL_MS * 10)
      expect(mockGetPaymentRequest).toHaveBeenCalledTimes(1)
    })

    it('refreshes immediately when the tab becomes visible, then resumes polling', async () => {
      mockGetPaymentRequest.mockResolvedValue(pendingRequest())

      await renderPage()
      await setHidden(true)
      await advance(POLL_INTERVAL_MS * 10)

      await setHidden(false)
      expect(mockGetPaymentRequest).toHaveBeenCalledTimes(2)

      await advance(POLL_INTERVAL_MS)
      expect(mockGetPaymentRequest).toHaveBeenCalledTimes(3)
    })

    it('does not restart polling on return once the request has settled', async () => {
      mockGetPaymentRequest.mockResolvedValue(pendingRequest({ status: 'paid' }))

      await renderPage()
      await setHidden(true)
      await setHidden(false)

      expect(mockGetPaymentRequest).toHaveBeenCalledTimes(1)
    })
  })

  it('stops polling once the request is paid', async () => {
    mockGetPaymentRequest
      .mockResolvedValueOnce(pendingRequest())
      .mockResolvedValue(pendingRequest({ status: 'paid' }))

    await renderPage()
    await advance(POLL_INTERVAL_MS)
    expect(mockGetPaymentRequest).toHaveBeenCalledTimes(2)

    await advance(POLL_INTERVAL_MS * 5)
    expect(mockGetPaymentRequest).toHaveBeenCalledTimes(2)
  })
})

describe('PaymentRequestPage share link', () => {
  const writeText = jest.fn()
  const share = jest.fn()

  beforeEach(() => {
    jest.useFakeTimers()
    mockGetPaymentRequest.mockReset().mockResolvedValue(pendingRequest())
    writeText.mockReset().mockResolvedValue(undefined)
    share.mockReset().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  })

  afterEach(() => {
    delete (navigator as { share?: unknown }).share
    jest.useRealTimers()
  })

  async function click(name: RegExp) {
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name }))
      await Promise.resolve()
    })
  }

  it('copies the page URL and resets the label after two seconds', async () => {
    await renderPage()
    await click(/copy payment link/i)

    expect(writeText).toHaveBeenCalledWith(window.location.href)
    expect(screen.getByRole('button', { name: /payment link copied/i })).toBeInTheDocument()

    await advance(2000)
    expect(screen.getByRole('button', { name: /copy payment link/i })).toBeInTheDocument()
  })

  it('keeps the copy label when the clipboard is blocked', async () => {
    writeText.mockRejectedValue(new Error('denied'))
    await renderPage()
    await click(/copy payment link/i)

    expect(screen.getByRole('button', { name: /copy payment link/i })).toBeInTheDocument()
  })

  it('hides Share when the browser has no share sheet', async () => {
    await renderPage()
    expect(screen.queryByRole('button', { name: /^share$/i })).not.toBeInTheDocument()
  })

  it('opens the share sheet with the amount and page URL', async () => {
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    await renderPage()
    await click(/^share$/i)

    expect(share).toHaveBeenCalledWith({
      title: expect.stringContaining('2.5'),
      url: window.location.href,
    })
  })

  it('ignores a dismissed share sheet', async () => {
    share.mockRejectedValue(new DOMException('cancelled', 'AbortError'))
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    await renderPage()
    await click(/^share$/i)

    expect(screen.getByRole('button', { name: /^share$/i })).toBeInTheDocument()
  })
})
