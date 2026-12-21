import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AuditLogPage from '../page'
import { api, type AuditLogEvent } from '@/lib/api'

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

const mockList = api.listAuditLogEvents as jest.Mock

const EVENTS: AuditLogEvent[] = [
  {
    id: 'e1',
    created_at: '2026-11-20T10:00:00Z',
    event_type: 'sign-in',
    description: 'Signed in from a new device',
  },
  {
    id: 'e2',
    created_at: '2026-11-21T10:00:00Z',
    event_type: 'api_key_created',
    description: 'Created API key "POS"',
  },
  {
    id: 'e3',
    created_at: '2026-11-22T10:00:00Z',
    event_type: 'sign-in',
    description: 'Signed in from a known device',
  },
  {
    id: 'e4',
    created_at: '2026-11-23T10:00:00Z',
    event_type: 'cash_out',
    description: 'Cashed out ₦50,000',
  },
]

beforeEach(() => {
  mockList.mockReset()
})

describe('AuditLogPage event type filter', () => {
  it('shows every loaded event when the filter is "All events"', async () => {
    mockList.mockResolvedValue(EVENTS)
    render(<AuditLogPage />)

    expect(await screen.findByText('Signed in from a new device')).toBeInTheDocument()
    expect(screen.getByText('Created API key "POS"')).toBeInTheDocument()
    expect(screen.getByText('Signed in from a known device')).toBeInTheDocument()
    expect(screen.getByText('Cashed out ₦50,000')).toBeInTheDocument()
  })

  it('filters the list down to the selected event type', async () => {
    const user = userEvent.setup()
    mockList.mockResolvedValue(EVENTS)
    render(<AuditLogPage />)

    await screen.findByText('Signed in from a new device')

    const select = screen.getByLabelText('Filter by event type')
    await user.selectOptions(select, 'sign-in')

    expect(screen.getByText('Signed in from a new device')).toBeInTheDocument()
    expect(screen.getByText('Signed in from a known device')).toBeInTheDocument()
    expect(screen.queryByText('Created API key "POS"')).not.toBeInTheDocument()
    expect(screen.queryByText('Cashed out ₦50,000')).not.toBeInTheDocument()
  })

  it('switches back to showing every event when "All events" is reselected', async () => {
    const user = userEvent.setup()
    mockList.mockResolvedValue(EVENTS)
    render(<AuditLogPage />)

    await screen.findByText('Signed in from a new device')

    const select = screen.getByLabelText('Filter by event type')
    await user.selectOptions(select, 'cash_out')
    expect(screen.getByText('Cashed out ₦50,000')).toBeInTheDocument()
    expect(screen.queryByText('Signed in from a new device')).not.toBeInTheDocument()

    await user.selectOptions(select, 'All events')
    expect(screen.getByText('Signed in from a new device')).toBeInTheDocument()
    expect(screen.getByText('Cashed out ₦50,000')).toBeInTheDocument()
  })

  it('offers each distinct event type as a filter option', async () => {
    mockList.mockResolvedValue(EVENTS)
    render(<AuditLogPage />)
    await screen.findByText('Signed in from a new device')

    const select = screen.getByLabelText('Filter by event type') as HTMLSelectElement
    const optionLabels = Array.from(select.options).map((option) => option.textContent)
    expect(optionLabels).toEqual(['All events', 'api key created', 'cash out', 'sign in'])
  })

  it('does not render a filter when there are no events', async () => {
    mockList.mockResolvedValue([])
    render(<AuditLogPage />)
    await screen.findByText(/No recent security events yet/)
    expect(screen.queryByLabelText('Filter by event type')).not.toBeInTheDocument()
  })
})
