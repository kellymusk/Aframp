import { render, screen, waitFor } from '@testing-library/react'
import { axe } from 'jest-axe'
import userEvent from '@testing-library/user-event'
import ApiKeysPage from '../page'
import { useAuthenticatedSession } from '@/components/session-provider'
import { api } from '@/lib/api'

jest.mock('@/components/session-provider', () => ({
  useAuthenticatedSession: jest.fn(),
}))

jest.mock('@/lib/api', () => ({
  api: {
    listApiKeys: jest.fn(),
    createApiKey: jest.fn(),
    revokeApiKey: jest.fn(),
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

const mockToken = 'test-token'

function key(overrides: Record<string, unknown> = {}) {
  return {
    id: 'key-1',
    merchant_id: 'm-1',
    name: 'Production server',
    key_preview: 'ak_live_••••1234',
    created_at: '2026-01-01T00:00:00Z',
    last_used_at: null,
    revoked_at: null,
    ...overrides,
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  ;(useAuthenticatedSession as jest.Mock).mockReturnValue({
    token: mockToken,
  })
  ;(api.listApiKeys as jest.Mock).mockResolvedValue([])
})

describe('ApiKeysPage accessibility', () => {
  it('has no accessibility violations when loaded with empty list', async () => {
    const { container } = render(<ApiKeysPage />)

    await waitFor(() => {
      expect(screen.getByText('API Keys')).toBeInTheDocument()
    })

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no accessibility violations when loaded with keys', async () => {
    ;(api.listApiKeys as jest.Mock).mockResolvedValue([key()])
    const { container } = render(<ApiKeysPage />)

    await waitFor(() => {
      expect(screen.getByText('Production server')).toBeInTheDocument()
    })

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no accessibility violations on error state', async () => {
    ;(api.listApiKeys as jest.Mock).mockRejectedValue(new Error('cannot load'))
    const { container } = render(<ApiKeysPage />)

    await waitFor(() => {
      expect(screen.getByText('cannot load')).toBeInTheDocument()
    })

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no accessibility violations when create dialog is open', async () => {
    const user = userEvent.setup()
    const { container } = render(<ApiKeysPage />)

    await waitFor(() => {
      expect(screen.getByText('API Keys')).toBeInTheDocument()
    })

    // Open create dialog
    await user.click(screen.getByRole('button', { name: /new key/i }))

    await waitFor(() => {
      expect(screen.getByLabelText(/key name/i)).toBeInTheDocument()
    })

    expect(await axe(container)).toHaveNoViolations()
  })
})