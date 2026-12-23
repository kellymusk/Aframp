import { render, screen } from '@testing-library/react'
import { axe } from 'jest-axe'
import { SWRConfig } from 'swr'
import { api, type Balance, type Payment, type PaymentRequest } from '@/lib/api'
import HomePage from '../page'

jest.mock('@/components/session-provider', () => ({
  useAuthenticatedSession: () => ({ token: 'tok-1' }),
}))

jest.mock('@/hooks/use-xlm-ngn-rate', () => ({
  useXlmNgnRate: () => ({ rate: 500 }),
}))

jest.mock('@/lib/api', () => ({
  api: {
    getBalances: jest.fn(),
    listTransactions: jest.fn(),
    listPaymentRequests: jest.fn(),
    getWallet: jest.fn(),
    listWithdrawals: jest.fn(),
  },
}))

const mockApi = jest.mocked(api)

// The chart is loaded lazily, and the first import of recharts is slow.
const CHART_TIMEOUT = 15_000
jest.setTimeout(30_000)

const balance = (asset: string, pending: bigint): Balance => ({
  merchant_id: 'm-1',
  asset,
  available: 500_000_000n,
  pending,
  updated_at: '',
})

const payment = (id: string, overrides: Partial<Payment> = {}): Payment => {
  const now = new Date().toISOString()
  return {
    id,
    merchant_id: 'm-1',
    wallet_id: 'w-1',
    wallet_address: 'G' + 'B'.repeat(55),
    tx_hash: 'a'.repeat(64),
    amount_stroops: 250_000_000n,
    asset: 'cNGN',
    network: 'stellar',
    status: 'confirmed',
    confirmations: 3,
    created_at: now,
    updated_at: now,
    ...overrides,
  }
}

const openRequest = (id: string): PaymentRequest => ({
  id,
  merchant_id: 'm-1',
  address: 'G' + 'B'.repeat(55),
  network: 'stellar',
  amount_stroops: 100_000_000n,
  asset: 'cNGN',
  memo: id,
  status: 'pending',
  expires_at: '2026-12-31T00:00:00Z',
  created_at: '2026-12-01T00:00:00Z',
  sep7_uri: null,
})

// The real widgets are rendered, so the check covers the dashboard as merchants see it.
function renderHome() {
  return render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <HomePage />
    </SWRConfig>
  )
}

const findChart = () =>
  screen.findByRole('heading', { name: 'Revenue' }, { timeout: CHART_TIMEOUT })

beforeEach(() => {
  jest.resetAllMocks()
  mockApi.getBalances.mockResolvedValue([])
  mockApi.listTransactions.mockResolvedValue([])
  mockApi.listPaymentRequests.mockResolvedValue([])
  mockApi.getWallet.mockRejectedValue(new Error('not found'))
  mockApi.listWithdrawals.mockResolvedValue([])
})

describe('HomePage accessibility', () => {
  it('has no violations with balances, payments and open requests', async () => {
    mockApi.getBalances.mockResolvedValue([balance('cNGN', 10_000_000n), balance('USDC', 0n)])
    mockApi.listTransactions.mockResolvedValue([
      payment('p-1'),
      payment('p-2', { asset: 'USDC' }),
      payment('p-3', { status: 'detected' }),
    ])
    // Six open requests also brings in the "View all" link.
    mockApi.listPaymentRequests.mockResolvedValue(
      ['r-1', 'r-2', 'r-3', 'r-4', 'r-5', 'r-6'].map(openRequest)
    )
    const { container } = renderHome()
    await findChart()

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations for a new merchant with no activity', async () => {
    const { container } = renderHome()
    await findChart()

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations in the error state', async () => {
    mockApi.getBalances.mockRejectedValue(new Error('Could not load balances'))
    const { container } = renderHome()
    await screen.findByText('Could not load balances')

    expect(await axe(container)).toHaveNoViolations()
  })
})
