import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ActiveSessions } from '../active-sessions'
import { api } from '@/lib/api'

jest.mock('@/components/session-provider', () => ({
  useAuthenticatedSession: () => ({ token: 'tok', userId: 'u1', merchantId: 'm1' }),
}))

jest.mock('@/lib/api', () => ({
  api: {
    listSessions: jest.fn(),
    revokeSession: jest.fn(),
  },
}))

const mockList = api.listSessions as jest.Mock

describe('ActiveSessions states', () => {
  beforeEach(() => {
    mockList.mockReset()
  })

  it('shows no sessions and no sign-out buttons for an empty list', async () => {
    mockList.mockResolvedValue([])
    render(<ActiveSessions />)

    expect(await screen.findByRole('heading', { name: /active sessions/i })).toBeInTheDocument()
    await screen.findByRole('list')
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    expect(screen.queryByRole('button', { name: /sign out/i })).not.toBeInTheDocument()
  })

  it('names a device without a description and omits a missing IP address', async () => {
    mockList.mockResolvedValue([
      {
        id: 's-anon',
        device: null,
        ip: null,
        created_at: '2026-11-10T08:00:00Z',
        last_seen_at: '2026-11-22T09:00:00Z',
      },
    ])
    render(<ActiveSessions />)

    expect(await screen.findByText('Unknown device')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign out unknown device' })).toBeInTheDocument()
    expect(screen.getByText(/^Last active/)).not.toHaveTextContent('·')
  })

  it('does not offer sign out for the current device, even when it is the only one', async () => {
    mockList.mockResolvedValue([
      {
        id: 's-current',
        device: 'Chrome on Windows',
        ip: '102.89.1.1',
        created_at: '2026-11-20T08:00:00Z',
        last_seen_at: '2026-11-24T09:00:00Z',
        current: true,
      },
    ])
    render(<ActiveSessions />)

    expect(await screen.findByText('This device')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /sign out/i })).not.toBeInTheDocument()
  })
})

describe('ActiveSessions failures and loading', () => {
  const phone = {
    id: 's-phone',
    device: 'Aframp on Android',
    ip: '102.89.2.2',
    created_at: '2026-11-10T08:00:00Z',
    last_seen_at: '2026-11-22T09:00:00Z',
  }
  const mockRevoke = api.revokeSession as jest.Mock

  beforeEach(() => {
    mockList.mockReset()
    mockRevoke.mockReset()
  })

  it('shows a fallback message when loading fails without an error message', async () => {
    mockList.mockRejectedValue('boom')
    render(<ActiveSessions />)

    expect(await screen.findByText('Could not load your sessions')).toBeInTheDocument()
  })

  it('does not show an error when the load is aborted', async () => {
    mockList.mockRejectedValue(new DOMException('aborted', 'AbortError'))
    render(<ActiveSessions />)

    await waitFor(() => expect(mockList).toHaveBeenCalled())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('aborts the pending load when it is unmounted', async () => {
    mockList.mockReturnValue(new Promise(() => {}))
    const { unmount } = render(<ActiveSessions />)

    await waitFor(() => expect(mockList).toHaveBeenCalled())
    const signal = mockList.mock.calls[0][1] as AbortSignal
    expect(signal.aborted).toBe(false)
    unmount()
    expect(signal.aborted).toBe(true)
  })

  it('shows a fallback message when signing a device out fails without an error message', async () => {
    const user = userEvent.setup()
    mockList.mockResolvedValue([phone])
    mockRevoke.mockRejectedValue('boom')
    render(<ActiveSessions />)

    await user.click(await screen.findByRole('button', { name: /sign out aframp on android/i }))

    expect(await screen.findByText('Could not sign that device out')).toBeInTheDocument()
    expect(screen.getByText('Aframp on Android')).toBeInTheDocument()
  })

  it('disables the button and says it is signing out while the request is in flight', async () => {
    const user = userEvent.setup()
    mockList.mockResolvedValue([phone])
    mockRevoke.mockReturnValue(new Promise(() => {}))
    render(<ActiveSessions />)

    await user.click(await screen.findByRole('button', { name: /sign out aframp on android/i }))

    const button = await screen.findByRole('button', { name: /sign out aframp on android/i })
    expect(button).toBeDisabled()
    expect(button).toHaveTextContent('Signing out…')
  })

  it('clears an earlier error when a later sign-out succeeds', async () => {
    const user = userEvent.setup()
    mockList.mockResolvedValue([phone])
    mockRevoke.mockRejectedValueOnce(new Error('Try again')).mockResolvedValueOnce(undefined)
    render(<ActiveSessions />)

    await user.click(await screen.findByRole('button', { name: /sign out aframp on android/i }))
    expect(await screen.findByText('Try again')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /sign out aframp on android/i }))
    await waitFor(() => expect(screen.queryByText('Try again')).not.toBeInTheDocument())
    expect(screen.queryByText('Aframp on Android')).not.toBeInTheDocument()
  })
})
