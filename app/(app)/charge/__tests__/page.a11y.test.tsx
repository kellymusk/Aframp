import { render, screen, fireEvent } from '@testing-library/react'
import { axe } from 'jest-axe'
import ChargePage from '../page'
import { api, ApiError } from '@/lib/api'

const mockPush = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}))

jest.mock('@/components/session-provider', () => ({
  useAuthenticatedSession: () => ({ token: 'test-token', userId: 'u-1', merchantId: 'm-1' }),
}))

jest.mock('@/lib/api', () => {
  class MockApiError extends Error {
    constructor(
      message: string,
      readonly status: number
    ) {
      super(message)
      this.name = 'ApiError'
    }
  }

  return {
    api: {
      createPaymentRequest: jest.fn(),
    },
    ApiError: MockApiError,
  }
})

const mockCreatePaymentRequest = api.createPaymentRequest as jest.Mock

function mockRateResponse(ngn = 250) {
  global.fetch = jest.fn().mockResolvedValue(
    new Response(JSON.stringify({ stellar: { ngn } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  ) as unknown as typeof fetch
}

describe('ChargePage accessibility', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    jest.clearAllMocks()
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  it('has no violations while the exchange rate is loading', async () => {
    global.fetch = jest.fn(() => new Promise(() => {})) as unknown as typeof fetch
    const { container } = render(<ChargePage />)

    expect(screen.getByText('Loading rate…')).toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations in the loaded state with an amount entered', async () => {
    mockRateResponse()
    const { container } = render(<ChargePage />)

    await screen.findByText(/1 XLM ≈ ₦250/)
    fireEvent.click(screen.getByRole('button', { name: '5' }))
    fireEvent.click(screen.getByRole('button', { name: '0' }))

    expect(screen.getByTestId('fiat-equivalent')).toHaveTextContent('≈ ₦12,500')
    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations when the exchange rate cannot be loaded', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch
    const { container } = render(<ChargePage />)

    expect(await screen.findByText('Rate unavailable')).toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations when a refresh fails and the rate is stale', async () => {
    mockRateResponse()
    const { container } = render(<ChargePage />)

    await screen.findByText(/1 XLM ≈ ₦250/)
    global.fetch = jest.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch
    fireEvent.click(screen.getByRole('button', { name: 'Refresh exchange rate' }))

    expect(await screen.findByTestId('stale-warning')).toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations when creating a charge fails', async () => {
    mockRateResponse()
    mockCreatePaymentRequest.mockRejectedValue(new ApiError('Payment gateway error', 500))
    const { container } = render(<ChargePage />)

    await screen.findByText(/1 XLM ≈ ₦250/)
    fireEvent.click(screen.getByRole('button', { name: '1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Show payment code' }))

    expect(await screen.findByText('Payment gateway error')).toBeInTheDocument()
    expect(await axe(container)).toHaveNoViolations()
  })
})
