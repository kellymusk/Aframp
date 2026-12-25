import { render, screen, waitFor } from '@testing-library/react'
import { axe } from 'jest-axe'
import userEvent from '@testing-library/user-event'
import TransactionsPage from '../page'
import { api } from '@/lib/api'

jest.mock('@/lib/api', () => ({
  api: {
    listTransactions: jest.fn(),
    listRefunds: jest.fn(),
    createRefund: jest.fn(),
  },
  ApiError: class ApiError extends Error {
    constructor(
      message: string,
      readonly status: number
    ) {
      super(message)
      this.name = 'ApiError'
    }
  },
}))

jest.mock('@/components/session-provider', () => ({
  useAuthenticatedSession: () => ({ token: 'test-token' }),
}))

const mockRouterReplace = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockRouterReplace }),
  usePathname: () => '/transactions',
  useSearchParams: () => new URLSearchParams(),
}))

const mockListTransactions = jest.mocked(api.listTransactions)
const mockListRefunds = jest.mocked(api.listRefunds)
const mockCreateRefund = jest.mocked(api.createRefund)

function payment(overrides: Record<string, unknown> = {}) {
  return {
    id: 'payment-1',
    merchant_id: 'merchant-1',
    wallet_id: 'wallet-1',
    wallet_address: 'GABCDEF1234567890',
    tx_hash: 'tx-hash',
    amount_stroops: 10_000_000n,
    asset: 'XLM',
    network: 'stellar',
    status: 'confirmed' as const,
    confirmations: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  mockListTransactions.mockResolvedValue([payment()])
  mockListRefunds.mockResolvedValue([])
  mockCreateRefund.mockResolvedValue({
    id: 'refund-1',
    payment_id: 'payment-1',
    merchant_id: 'merchant-1',
    amount_stroops: 5_000_000n,
    asset: 'XLM',
    status: 'pending' as const,
    recipient: 'GRECIPIENT',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  })
})

describe('TransactionsPage accessibility', () => {
  it('has no accessibility violations when loaded with payments', async () => {
    mockListTransactions.mockResolvedValue([payment()])
    const { container } = render(<TransactionsPage />)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Payments' })).toBeInTheDocument()
    })

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no accessibility violations when empty', async () => {
    mockListTransactions.mockResolvedValue([])
    const { container } = render(<TransactionsPage />)

    await waitFor(() => {
      expect(
        screen.getByText(/no payments yet/i)
      ).toBeInTheDocument()
    })

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no accessibility violations on error state', async () => {
    mockListTransactions.mockRejectedValue(new Error('boom'))
    const { container } = render(<TransactionsPage />)

    await waitFor(() => {
      expect(screen.getByText('boom')).toBeInTheDocument()
    })

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no accessibility violations when refund dialog is open', async () => {
    const user = userEvent.setup()
    mockListTransactions.mockResolvedValue([payment()])
    const { container } = render(<TransactionsPage />)

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Payments' })).toBeInTheDocument()
    })

    // Open refund dialog
    await user.click(screen.getByRole('button', { name: 'Refund' }))

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Refund payment' })).toBeInTheDocument()
    })

    expect(await axe(container)).toHaveNoViolations()
  })
})