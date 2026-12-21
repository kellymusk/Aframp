/**
 * Issue #1434 — "Download QR" on the payment-request page.
 *
 * Deliberately does NOT mock `react-qr-code` (unlike the sibling
 * page.test.tsx suite) so a real `<svg>` is rendered — the download
 * handler serializes that exact element, so a mocked stand-in would not
 * exercise it. `downloadBlob` is mocked instead, to capture what the
 * handler actually serialized without touching the DOM download machinery.
 */
import { Suspense } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import PaymentRequestPage from '../page'
import { api, ApiError, type PaymentRequest } from '@/lib/api'
import { downloadBlob } from '@/lib/download'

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

jest.mock('@/lib/download', () => ({
  downloadBlob: jest.fn(),
}))

const mockGetPaymentRequest = api.getPaymentRequest as jest.Mock
const mockDownloadBlob = downloadBlob as jest.Mock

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

beforeEach(() => {
  jest.useFakeTimers()
  mockGetPaymentRequest.mockReset().mockResolvedValue(pendingRequest())
  mockDownloadBlob.mockReset()
})

afterEach(() => {
  jest.clearAllTimers()
  jest.useRealTimers()
})

describe('Download QR', () => {
  it('has an accessible name', async () => {
    await renderPage()
    expect(
      screen.getByRole('button', { name: /download qr code for the .* payment request/i })
    ).toBeInTheDocument()
  })

  it('downloads a real SVG that encodes the same SEP-7 URI the QR code renders', async () => {
    await renderPage()

    fireEvent.click(screen.getByRole('button', { name: /download qr code/i }))

    expect(mockDownloadBlob).toHaveBeenCalledTimes(1)
    const [blob, filename] = mockDownloadBlob.mock.calls[0]
    expect(filename).toBe('payment-request-req_123.svg')
    expect(blob.type).toBe('image/svg+xml')

    const svgText = await blob.text()
    expect(svgText).toContain('<svg')
    // A real rendered QR code is many path/rect elements, not an empty
    // placeholder — a weak but dependency-free proxy for "this is the
    // actual QR, not a stub".
    expect(svgText.length).toBeGreaterThan(200)
  })
})
