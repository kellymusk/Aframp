import type { ComponentType } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { axe } from 'jest-axe'
import { api, type AdminOverview } from '@/lib/api'
import AdminOverviewPage from '../page'
import AdminMerchantsPage from '../merchants/page'
import AdminPaymentRequestsPage from '../payment-requests/page'
import AdminTransactionsPage from '../transactions/page'
import AdminUsersPage from '../users/page'
import AdminWalletsPage from '../wallets/page'
import AdminWithdrawalsPage from '../withdrawals/page'

jest.mock('@/components/session-provider', () => ({
  useAuthenticatedSession: () => ({ token: 'admin-token' }),
}))

jest.mock('@/lib/api', () => ({
  api: {
    adminOverview: jest.fn(),
    adminMerchants: jest.fn(),
    adminPaymentRequests: jest.fn(),
    adminTransactions: jest.fn(),
    adminUsers: jest.fn(),
    adminWallets: jest.fn(),
    adminWithdrawals: jest.fn(),
  },
}))

const ADDRESS = 'G' + 'B'.repeat(55)
const base = {
  id: 'row-1',
  merchant_id: 'm1',
  merchant_name: 'Okafor Textiles',
  created_at: '2026-10-02T09:13:00Z',
  updated_at: '2026-10-02T09:13:00Z',
}
const money = { amount_stroops: 500_000_000n, asset: 'cNGN' }

const overview: AdminOverview = {
  total_users: 12,
  total_merchants: 8,
  total_wallets: 7,
  balances_by_asset: [{ asset: 'cNGN', available: 500_000_000n, pending: 10_000_000n }],
  payments_by_status: [
    { status: 'confirmed', count: 5 },
    { status: 'failed', count: 1 },
  ],
  withdrawals_by_status: [{ status: 'pending', count: 2 }],
  payment_requests_by_status: [{ status: 'paid', count: 3 }],
}

const emptyOverview: AdminOverview = {
  total_users: 0,
  total_merchants: 0,
  total_wallets: 0,
  balances_by_asset: [],
  payments_by_status: [],
  withdrawals_by_status: [],
  payment_requests_by_status: [],
}

interface ListCase {
  name: string
  Page: ComponentType
  load: keyof typeof api
  row: Record<string, unknown>
  empty: string
}

const lists: ListCase[] = [
  {
    name: 'merchants',
    Page: AdminMerchantsPage,
    load: 'adminMerchants',
    row: { ...base, name: 'Okafor Textiles', owner_email: 'ada@ok.ng', wallet_address: ADDRESS },
    empty: 'No merchants yet.',
  },
  {
    name: 'payment requests',
    Page: AdminPaymentRequestsPage,
    load: 'adminPaymentRequests',
    row: { ...base, ...money, memo: 'INV-1', status: 'paid', expires_at: base.created_at },
    empty: 'No payment requests yet.',
  },
  {
    name: 'transactions',
    Page: AdminTransactionsPage,
    load: 'adminTransactions',
    row: {
      ...base,
      ...money,
      wallet_address: ADDRESS,
      tx_hash: 'a'.repeat(64),
      network: 'stellar',
      status: 'confirmed',
      confirmations: 3,
    },
    empty: 'No transactions yet.',
  },
  {
    name: 'users',
    Page: AdminUsersPage,
    load: 'adminUsers',
    row: { ...base, name: 'Ada Okafor', email: 'ada@ok.ng', is_admin: true },
    empty: 'No users yet.',
  },
  {
    name: 'wallets',
    Page: AdminWalletsPage,
    load: 'adminWallets',
    row: { ...base, address: ADDRESS, network: 'stellar' },
    empty: 'No wallets yet.',
  },
  {
    name: 'withdrawals',
    Page: AdminWithdrawalsPage,
    load: 'adminWithdrawals',
    row: {
      ...base,
      ...money,
      status: 'failed',
      provider: 'flutterwave',
      provider_reference: 'FLW-1',
      bank_code: '044',
      account_number: '0123456789',
      failure_reason: 'Account name mismatch',
    },
    empty: 'No withdrawals yet.',
  },
]

const mockLoad = (method: keyof typeof api) => api[method] as unknown as jest.Mock

beforeEach(() => jest.resetAllMocks())

describe('admin overview accessibility', () => {
  it.each([
    ['with totals', overview],
    ['with no data', emptyOverview],
  ])('has no violations %s', async (_state, data) => {
    mockLoad('adminOverview').mockResolvedValue(data)
    const { container } = render(<AdminOverviewPage />)
    await screen.findByRole('heading', { name: 'Overview' })

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations in the error state', async () => {
    mockLoad('adminOverview').mockRejectedValue(new Error('Server down'))
    const { container } = render(<AdminOverviewPage />)
    await screen.findByText('Server down')

    expect(await axe(container)).toHaveNoViolations()
  })
})

describe.each(lists)('admin $name list accessibility', ({ Page, load, row, empty }) => {
  it('has no violations with rows', async () => {
    mockLoad(load).mockResolvedValue([row])
    const { container } = render(<Page />)
    await screen.findByRole('table')

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations when a search matches nothing', async () => {
    mockLoad(load).mockResolvedValue([row])
    const { container } = render(<Page />)
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'zzz' } })
    expect(screen.getByText(/no rows match/i)).toBeInTheDocument()

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations when empty', async () => {
    mockLoad(load).mockResolvedValue([])
    const { container } = render(<Page />)
    await screen.findByText(empty)

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations in the error state', async () => {
    mockLoad(load).mockRejectedValue(new Error('Server down'))
    const { container } = render(<Page />)
    await screen.findByText('Server down')

    expect(await axe(container)).toHaveNoViolations()
  })
})
