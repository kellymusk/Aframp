import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { WalletSidebar } from '@/components/wallet/wallet-sidebar'
import { useSession } from '@/components/session-provider'
import { useStellarStatus } from '@/hooks/use-stellar-status'
import { usePathname, useRouter } from 'next/navigation'

jest.mock('@/components/session-provider', () => ({
  useSession: jest.fn(),
}))

jest.mock('@/hooks/use-stellar-status', () => ({
  useStellarStatus: jest.fn(),
}))

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
  useRouter: jest.fn(),
}))

describe('WalletSidebar', () => {
  const signOut = jest.fn()
  const replace = jest.fn()

  beforeEach(() => {
    signOut.mockReset()
    replace.mockReset()
    ;(useRouter as jest.Mock).mockReturnValue({ replace })
    ;(useSession as jest.Mock).mockReturnValue({
      session: { token: 't', user_id: 'u', merchant_id: 'm' },
      ready: true,
      me: undefined,
      signOut,
      signIn: jest.fn(),
      signUp: jest.fn(),
    })
    ;(useStellarStatus as jest.Mock).mockReturnValue({
      status: 'operational',
      description: 'All systems operational',
    })
  })

  async function renderSidebar() {
    await act(async () => {
      render(<WalletSidebar />)
      await Promise.resolve()
    })
  }

  it('highlights Home nav item when on home route', async () => {
    ;(usePathname as jest.Mock).mockReturnValue('/home')
    await renderSidebar()

    const homeLink = screen.getByRole('link', { name: /home/i })
    expect(homeLink).toHaveClass('bg-nav-active', 'font-bold', 'text-white')
  })

  it('highlights Cash Out nav item when on withdraw route', async () => {
    ;(usePathname as jest.Mock).mockReturnValue('/withdraw')
    await renderSidebar()

    const cashOutLink = screen.getByRole('link', { name: /cash out/i })
    expect(cashOutLink).toHaveClass('bg-nav-active', 'font-bold', 'text-white')
  })

  it('highlights Send nav item when on send route', async () => {
    ;(usePathname as jest.Mock).mockReturnValue('/send')
    await renderSidebar()

    const sendLink = screen.getByRole('link', { name: /send money/i })
    expect(sendLink).toHaveClass('bg-nav-active', 'font-bold', 'text-white')
  })

  it('highlights Transactions nav item when on transactions route', async () => {
    ;(usePathname as jest.Mock).mockReturnValue('/transactions')
    await renderSidebar()

    const transactionsLink = screen.getByRole('link', { name: /payments/i })
    expect(transactionsLink).toHaveClass('bg-nav-active', 'font-bold', 'text-white')
  })

  it('highlights nav item when on nested route', async () => {
    ;(usePathname as jest.Mock).mockReturnValue('/transactions/details')
    await renderSidebar()

    const transactionsLink = screen.getByRole('link', { name: /payments/i })
    expect(transactionsLink).toHaveClass('bg-nav-active', 'font-bold', 'text-white')
  })

  it('does not highlight inactive nav items', async () => {
    ;(usePathname as jest.Mock).mockReturnValue('/home')
    await renderSidebar()

    const sendLink = screen.getByRole('link', { name: /send money/i })
    expect(sendLink).not.toHaveClass('bg-nav-active', 'font-bold', 'text-white')
    expect(sendLink).toHaveClass('text-dim')
  })

  describe('Network Status Badge', () => {
    it('displays operational status with green badge', async () => {
      ;(useStellarStatus as jest.Mock).mockReturnValue({
        status: 'operational',
        description: 'All systems operational',
      })
      await renderSidebar()

      const badge = screen.getByRole('img', { name: /stellar network status/i })
      expect(badge).toHaveClass('bg-green-500')
      expect(badge).toHaveAttribute('title', 'Stellar Network: All systems operational')
      expect(badge).toHaveAttribute('aria-label', 'Stellar Network status: All systems operational')
    })

    it('displays degraded status with amber badge', async () => {
      ;(useStellarStatus as jest.Mock).mockReturnValue({
        status: 'degraded',
        description: 'Degraded performance detected',
      })
      await renderSidebar()

      const badge = screen.getByRole('img', { name: /stellar network status/i })
      expect(badge).toHaveClass('bg-amber-500')
      expect(badge).toHaveAttribute('title', 'Stellar Network: Degraded performance detected')
      expect(badge).toHaveAttribute('aria-label', 'Stellar Network status: Degraded performance detected')
    })

    it('displays outage status with red badge', async () => {
      ;(useStellarStatus as jest.Mock).mockReturnValue({
        status: 'outage',
        description: 'Service outage in progress',
      })
      await renderSidebar()

      const badge = screen.getByRole('img', { name: /stellar network status/i })
      expect(badge).toHaveClass('bg-red-500')
      expect(badge).toHaveAttribute('title', 'Stellar Network: Service outage in progress')
      expect(badge).toHaveAttribute('aria-label', 'Stellar Network status: Service outage in progress')
    })

    it('displays unknown status with gray badge', async () => {
      ;(useStellarStatus as jest.Mock).mockReturnValue({
        status: 'unknown',
        description: 'Status unknown',
      })
      await renderSidebar()

      const badge = screen.getByRole('img', { name: /stellar network status/i })
      expect(badge).toHaveClass('bg-gray-500')
      expect(badge).toHaveAttribute('title', 'Stellar Network: Status unknown')
      expect(badge).toHaveAttribute('aria-label', 'Stellar Network status: Status unknown')
    })
  })

  describe('Admin Link', () => {
    it('does not display Admin link when user is not an admin', async () => {
      ;(useSession as jest.Mock).mockReturnValue({
        session: { token: 't', user_id: 'u', merchant_id: 'm' },
        ready: true,
        me: { is_admin: false },
        signOut,
        signIn: jest.fn(),
        signUp: jest.fn(),
      })
      await renderSidebar()

      expect(screen.queryByRole('link', { name: /admin/i })).not.toBeInTheDocument()
    })

    it('displays Admin link when user is an admin', async () => {
      ;(useSession as jest.Mock).mockReturnValue({
        session: { token: 't', user_id: 'u', merchant_id: 'm' },
        ready: true,
        me: { is_admin: true },
        signOut,
        signIn: jest.fn(),
        signUp: jest.fn(),
      })
      await renderSidebar()

      const adminLink = screen.getByRole('link', { name: /admin/i })
      expect(adminLink).toBeInTheDocument()
      expect(adminLink).toHaveAttribute('href', '/admin')
    })

    it('highlights Admin link when on admin route and user is admin', async () => {
      ;(usePathname as jest.Mock).mockReturnValue('/admin')
      ;(useSession as jest.Mock).mockReturnValue({
        session: { token: 't', user_id: 'u', merchant_id: 'm' },
        ready: true,
        me: { is_admin: true },
        signOut,
        signIn: jest.fn(),
        signUp: jest.fn(),
      })
      await renderSidebar()

      const adminLink = screen.getByRole('link', { name: /admin/i })
      expect(adminLink).toHaveClass('bg-nav-active', 'font-bold', 'text-white')
    })

    it('highlights Admin link when on nested admin route and user is admin', async () => {
      ;(usePathname as jest.Mock).mockReturnValue('/admin/users')
      ;(useSession as jest.Mock).mockReturnValue({
        session: { token: 't', user_id: 'u', merchant_id: 'm' },
        ready: true,
        me: { is_admin: true },
        signOut,
        signIn: jest.fn(),
        signUp: jest.fn(),
      })
      await renderSidebar()

      const adminLink = screen.getByRole('link', { name: /admin/i })
      expect(adminLink).toHaveClass('bg-nav-active', 'font-bold', 'text-white')
    })
  })

  describe('Sign Out', () => {
    it('calls signOut and navigates to login when sign out button is clicked', async () => {
      const user = userEvent.setup()
      await renderSidebar()

      const signOutButton = screen.getByRole('button', { name: /sign out/i })
      await user.click(signOutButton)

      expect(signOut).toHaveBeenCalledTimes(1)
      expect(replace).toHaveBeenCalledWith('/login')
    })

    it('displays sign out button with correct styling', async () => {
      await renderSidebar()

      const signOutButton = screen.getByRole('button', { name: /sign out/i })
      expect(signOutButton).toHaveClass('text-dim', 'hover:bg-raised', 'hover:text-bright')
    })

    it('displays security message in footer', async () => {
      await renderSidebar()

      expect(screen.getByText('Secure. Non-custodial. Always on.')).toBeInTheDocument()
    })
  })
})
