import { render, screen } from '@testing-library/react'
import { axe } from 'jest-axe'
import { api, ApiError, type AuditLogEvent } from '@/lib/api'
import AuditLogPage from '../page'

jest.mock('@/lib/api', () => {
  class ApiError extends Error {
    constructor(
      message: string,
      readonly status: number
    ) {
      super(message)
    }
  }
  return { api: { listAuditLogEvents: jest.fn() }, ApiError }
})

jest.mock('@/components/session-provider', () => ({
  useAuthenticatedSession: () => ({ token: 'tok' }),
}))

const mockList = jest.mocked(api.listAuditLogEvents)

const events: AuditLogEvent[] = [
  {
    id: 'e1',
    created_at: '2026-11-20T10:00:00Z',
    event_type: 'api_key_created',
    description: 'Created API key "POS"',
    ip_address: '203.0.113.7',
  },
  { id: 'e2', created_at: '2026-11-19T10:00:00Z', event_type: 'sign-in' },
]

beforeEach(() => {
  mockList.mockReset()
})

describe('AuditLogPage accessibility', () => {
  it('has no violations while loading', async () => {
    mockList.mockReturnValue(new Promise(() => {}))
    const { container } = render(<AuditLogPage />)
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations with events and the type filter', async () => {
    mockList.mockResolvedValue(events)
    const { container } = render(<AuditLogPage />)
    await screen.findByRole('combobox', { name: 'Filter by event type' })

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations when there are no events', async () => {
    mockList.mockResolvedValue([])
    const { container } = render(<AuditLogPage />)
    await screen.findByText(/no recent security events yet/i)

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations when the audit log is unavailable', async () => {
    mockList.mockRejectedValue(new ApiError('not found', 404))
    const { container } = render(<AuditLogPage />)
    await screen.findByRole('heading', { name: 'Audit log coming soon', level: 3 })

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations in the error state', async () => {
    mockList.mockRejectedValue(new ApiError('Server down', 500))
    const { container } = render(<AuditLogPage />)
    await screen.findByText('Server down')

    expect(await axe(container)).toHaveNoViolations()
  })
})
