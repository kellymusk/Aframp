import { render, screen, waitFor } from '@testing-library/react'
import { axe } from 'jest-axe'
import ProfilePage from '../page'
import { api } from '@/lib/api'

// ── Module mocks ──────────────────────────────────────────────────────────────

jest.mock('next/navigation', () => ({ useRouter: () => ({ replace: jest.fn() }) }))

const mockMe = {
  id: '1',
  email: 'current@example.com',
  name: 'Test User',
  merchant_name: 'Test Merchant',
}

jest.mock('@/lib/api', () => ({
  api: {
    changeEmail: jest.fn().mockResolvedValue({ message: 'ok' }),
    updateProfile: jest.fn(() => Promise.resolve(mockMe)),
    deleteAccount: jest.fn().mockResolvedValue({}),
    listSessions: jest.fn().mockResolvedValue([]),
  },
  ApiError: class ApiError extends Error {
    status: number
    constructor(msg: string, status: number) {
      super(msg)
      this.status = status
    }
  },
}))

jest.mock('@/components/session-provider', () => ({
  useAuthenticatedSession: () => ({ token: 'tok' }),
  useSession: () => ({ signOut: jest.fn(), refreshMe: jest.fn(), me: mockMe }),
}))

jest.mock('@/components/push-notification-toggle', () => ({
  PushNotificationToggle: () => <div>push toggle</div>,
}))

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('ProfilePage accessibility', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('has no accessibility violations when loaded', async () => {
    const { container } = render(<ProfilePage />)

    await waitFor(() => {
      expect(screen.getByText('Test Merchant')).toBeInTheDocument()
    })

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no accessibility violations when API returns error', async () => {
    jest.mocked(api.changeEmail).mockRejectedValueOnce(new Error('Email already in use'))

    const { container } = render(<ProfilePage />)

    await waitFor(() => {
      expect(screen.getByText('Test Merchant')).toBeInTheDocument()
    })

    expect(await axe(container)).toHaveNoViolations()
  })
})