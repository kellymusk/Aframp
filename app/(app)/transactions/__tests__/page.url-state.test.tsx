import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TransactionsPage from '../page'
import { api } from '@/lib/api'

jest.mock('@/lib/api', () => ({
  api: {
    listTransactions: jest.fn(),
    getBalances: jest.fn(),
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

const mockReplace = jest.fn()
let currentParams = new URLSearchParams()

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace }),
  usePathname: () => '/transactions',
  useSearchParams: () => currentParams,
}))

const mockListTransactions = api.listTransactions as jest.Mock
const mockGetBalances = api.getBalances as jest.Mock
const mockListRefunds = api.listRefunds as jest.Mock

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
    status: 'confirmed',
    confirmations: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  }
}

const confirmed = payment({ id: 'p-confirmed', amount_stroops: 10_000_000n, tx_hash: 'hash-confirmed' })
const failed = payment({
  id: 'p-failed',
  status: 'failed',
  amount_stroops: 20_000_000n,
  tx_hash: 'hash-failed',
  wallet_address: 'GFAILEDWALLET',
})

beforeEach(() => {
  jest.clearAllMocks()
  currentParams = new URLSearchParams()
  mockListTransactions.mockResolvedValue([confirmed, failed])
  mockGetBalances.mockResolvedValue([])
  mockListRefunds.mockResolvedValue([])
})

describe('TransactionsPage URL state', () => {
  it('reads the initial search and status filter from the URL on load', async () => {
    currentParams = new URLSearchParams('q=GFAILED&status=failed')
    render(<TransactionsPage />)

    expect(await screen.findByText('2 XLM')).toBeInTheDocument()
    expect(screen.queryByText('1 XLM')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Search')).toHaveValue('GFAILED')
    expect(screen.getByLabelText('Payment status')).toHaveValue('failed')
  })

  it('ignores an invalid status value from the URL', async () => {
    currentParams = new URLSearchParams('status=not-a-real-status')
    render(<TransactionsPage />)

    await screen.findByText('2 XLM')
    expect(screen.getByLabelText('Payment status')).toHaveValue('all')
  })

  it('writes the search query to the URL after the debounce settles', async () => {
    const user = userEvent.setup()
    render(<TransactionsPage />)
    await screen.findByText('2 XLM')

    await user.type(screen.getByLabelText('Search'), 'GFAILED')

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/transactions?q=GFAILED', { scroll: false })
    })
  })

  it('writes the status filter to the URL and omits the param for "all"', async () => {
    const user = userEvent.setup()
    render(<TransactionsPage />)
    await screen.findByText('2 XLM')

    await user.selectOptions(screen.getByLabelText('Payment status'), 'failed')
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/transactions?status=failed', { scroll: false })
    })

    mockReplace.mockClear()
    await user.selectOptions(screen.getByLabelText('Payment status'), 'all')
    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/transactions', { scroll: false })
    })
  })

  it('combines search and status into the same query string', async () => {
    const user = userEvent.setup()
    render(<TransactionsPage />)
    await screen.findByText('2 XLM')

    await user.selectOptions(screen.getByLabelText('Payment status'), 'failed')
    await user.type(screen.getByLabelText('Search'), 'GFAILED')

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/transactions?q=GFAILED&status=failed', {
        scroll: false,
      })
    })
  })

  it('updates the visible filters and list when the URL changes externally (back/forward)', async () => {
    currentParams = new URLSearchParams('q=GFAILED&status=failed')
    const { rerender } = render(<TransactionsPage />)

    expect(await screen.findByText('2 XLM')).toBeInTheDocument()
    expect(screen.queryByText('1 XLM')).not.toBeInTheDocument()

    // Simulate the browser's back button landing on the un-filtered URL.
    currentParams = new URLSearchParams()
    rerender(<TransactionsPage />)

    await waitFor(() => {
      expect(screen.getByLabelText('Search')).toHaveValue('')
      expect(screen.getByLabelText('Payment status')).toHaveValue('all')
    })
    expect(screen.getByText('1 XLM')).toBeInTheDocument()
    expect(screen.getByText('2 XLM')).toBeInTheDocument()

    // The resulting re-sync must not immediately fight the navigation by
    // writing the old filters straight back onto the URL.
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('does not call replace when the URL already matches the current filters', async () => {
    currentParams = new URLSearchParams('status=failed')
    render(<TransactionsPage />)
    await screen.findByText('2 XLM')

    expect(mockReplace).not.toHaveBeenCalled()
  })
})
