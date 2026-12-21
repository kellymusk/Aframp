import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import WalletPage from '../page'
import { api } from '@/lib/api'

jest.mock('@/components/session-provider', () => ({
  useAuthenticatedSession: () => ({
    token: 'test-token',
    userId: 'user-1',
    merchantId: 'merchant-1',
  }),
  useSession: () => ({
    me: {
      user_id: 'user-1',
      email: 'test@example.com',
      name: 'Test User',
      merchant_name: 'Test Merchant',
      is_admin: false,
      created_at: '2024-01-01T00:00:00Z',
      merchant_id: 'merchant-1',
    },
  }),
}))

jest.mock('@/lib/api', () => ({
  api: {
    getWallet: jest.fn(),
    getBalances: jest.fn(),
    createWallet: jest.fn(),
  },
  ApiError: class ApiError extends Error {
    constructor(
      message: string,
      public status: number
    ) {
      super(message)
    }
  },
}))

jest.mock('react-qr-code', () => ({
  __esModule: true,
  default: ({ value }: { value: string }) => <div data-testid="qr-code">{value}</div>,
}))

const mockWallet = {
  id: 'wallet-1',
  merchant_id: 'merchant-1',
  address: 'GTEST123EXAMPLEADDRESS456',
  network: 'TESTNET',
  created_at: '2024-01-01T00:00:00Z',
}

describe('WalletPage network badge', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ;(api.getWallet as jest.Mock).mockResolvedValue(mockWallet)
    ;(api.getBalances as jest.Mock).mockResolvedValue([])
  })

  it('shows the network badge in the header and next to the address', async () => {
    render(<WalletPage />)

    await waitFor(() => {
      expect(screen.getByText(mockWallet.address)).toBeInTheDocument()
    })

    const badges = screen.getAllByTestId('network-badge')
    expect(badges).toHaveLength(2)
    badges.forEach((badge) => {
      expect(badge).toHaveTextContent('Testnet')
      expect(badge.className).toContain('text-amber-400')
    })
  })

  it('shows the network badge and address in the QR code modal', async () => {
    const user = userEvent.setup()
    render(<WalletPage />)

    await waitFor(() => {
      expect(screen.getByText(mockWallet.address)).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: /show qr code/i }))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Wallet QR code')
    expect(screen.getByTestId('qr-code')).toHaveTextContent(mockWallet.address)
    expect(within(dialog).getByTestId('network-badge')).toHaveTextContent('Testnet')
  })

  it('shows a green Mainnet badge for a mainnet wallet', async () => {
    ;(api.getWallet as jest.Mock).mockResolvedValue({ ...mockWallet, network: 'PUBLIC' })
    render(<WalletPage />)

    await waitFor(() => {
      expect(screen.getByText(mockWallet.address)).toBeInTheDocument()
    })

    const badges = screen.getAllByTestId('network-badge')
    expect(badges[0]).toHaveTextContent('Mainnet')
    expect(badges[0].className).toContain('text-green-400')
  })
})
