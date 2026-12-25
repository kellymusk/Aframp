import { act, renderHook, waitFor } from '@testing-library/react'
import { useStellarStatus } from '@/hooks/use-stellar-status'
import { captureError, log } from '@/lib/observability'

jest.mock('@/lib/observability', () => ({
  captureError: jest.fn(),
  log: jest.fn(),
}))

// Mock fetch globally
const mockFetch = jest.fn()
global.fetch = mockFetch

describe('useStellarStatus', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('initially returns loading status', () => {
    mockFetch.mockImplementation(() => new Promise(() => {})) // Never resolves

    const { result } = renderHook(() => useStellarStatus())

    expect(result.current.status).toBe('loading')
    expect(result.current.description).toBe('Loading network status...')
  })

  it('returns operational status when indicator is none', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => ({
        status: {
          indicator: 'none',
          description: 'All Systems Operational',
        },
      }),
    })

    const { result } = renderHook(() => useStellarStatus())

    await waitFor(() => {
      expect(result.current.status).toBe('operational')
      expect(result.current.description).toBe('All Systems Operational')
    })
  })

  it('returns degraded status when indicator is minor', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => ({
        status: {
          indicator: 'minor',
          description: 'Some systems experiencing issues',
        },
      }),
    })

    const { result } = renderHook(() => useStellarStatus())

    await waitFor(() => {
      expect(result.current.status).toBe('degraded')
      expect(result.current.description).toBe('Some systems experiencing issues')
    })
  })

  it('returns outage status when indicator is major', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => ({
        status: {
          indicator: 'major',
          description: 'Major outage detected',
        },
      }),
    })

    const { result } = renderHook(() => useStellarStatus())

    await waitFor(() => {
      expect(result.current.status).toBe('outage')
      expect(result.current.description).toBe('Major outage detected')
    })
  })

  it('returns outage status when indicator is critical', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => ({
        status: {
          indicator: 'critical',
          description: 'Critical system failure',
        },
      }),
    })

    const { result } = renderHook(() => useStellarStatus())

    await waitFor(() => {
      expect(result.current.status).toBe('outage')
      expect(result.current.description).toBe('Critical system failure')
    })
  })

  it('returns error status when fetch fails', async () => {
    const error = new Error('Network error')
    mockFetch.mockRejectedValue(error)

    const { result } = renderHook(() => useStellarStatus())

    await waitFor(() => {
      expect(result.current.status).toBe('error')
      expect(result.current.description).toBe('Unable to fetch network status')
    })

    expect(captureError).toHaveBeenCalledWith(
      error,
      expect.objectContaining({ context: expect.stringContaining('status fetch failed') })
    )
  })

  it('returns error status when response is not ok', async () => {
    mockFetch.mockResolvedValue({
      ok: false,
    })

    const { result } = renderHook(() => useStellarStatus())

    await waitFor(() => {
      expect(result.current.status).toBe('error')
      expect(result.current.description).toBe('Unable to fetch network status')
    })

    expect(captureError).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ context: expect.stringContaining('status fetch failed') })
    )
  })

  it('logs a warning when fetch rejects with a non-Error value', async () => {
    mockFetch.mockRejectedValue('boom')

    const { result } = renderHook(() => useStellarStatus())

    await waitFor(() => {
      expect(result.current.status).toBe('error')
      expect(result.current.description).toBe('Unable to fetch network status')
    })

    expect(log).toHaveBeenCalledWith(
      'warning',
      expect.stringContaining('status fetch failed'),
      expect.anything()
    )
  })

  it('polls status every 60 seconds', async () => {
    let callCount = 0
    mockFetch.mockImplementation(() => {
      callCount++
      return Promise.resolve({
        ok: true,
        json: () => ({
          status: {
            indicator: 'none',
            description: `Status update ${callCount}`,
          },
        }),
      })
    })

    const { result } = renderHook(() => useStellarStatus())

    // Initial call
    await waitFor(() => {
      expect(result.current.description).toBe('Status update 1')
    })

    // Fast-forward 60 seconds
    jest.advanceTimersByTime(60000)

    await waitFor(() => {
      expect(result.current.description).toBe('Status update 2')
    })

    expect(callCount).toBe(2)
  })

  it('handles missing status data gracefully', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => ({}),
    })

    const { result } = renderHook(() => useStellarStatus())

    await waitFor(() => {
      expect(result.current.status).toBe('operational') // defaults to operational
      expect(result.current.description).toBe('Unknown status')
    })
  })

  it('uses testnet URL when NEXT_PUBLIC_STELLAR_NETWORK is TESTNET', async () => {
    process.env.NEXT_PUBLIC_STELLAR_NETWORK = 'TESTNET'

    mockFetch.mockResolvedValue({
      ok: true,
      json: () => ({
        status: {
          indicator: 'none',
          description: 'Testnet operational',
        },
      }),
    })

    renderHook(() => useStellarStatus())

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        'https://status.testnet.stellar.org/api/v2/status.json'
      )
    })

    delete process.env.NEXT_PUBLIC_STELLAR_NETWORK
  })

  it('uses mainnet URL when NEXT_PUBLIC_STELLAR_NETWORK is MAINNET or not set', async () => {
    process.env.NEXT_PUBLIC_STELLAR_NETWORK = 'MAINNET'

    mockFetch.mockResolvedValue({
      ok: true,
      json: () => ({
        status: {
          indicator: 'none',
          description: 'Mainnet operational',
        },
      }),
    })

    renderHook(() => useStellarStatus())

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('https://status.stellar.org/api/v2/status.json')
    })

    delete process.env.NEXT_PUBLIC_STELLAR_NETWORK
  })
})

describe('useStellarStatus after unmount', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('does not update state when the response arrives after unmount', async () => {
    let resolveFetch: (value: unknown) => void = () => {}
    mockFetch.mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve
      })
    )
    const { result, unmount } = renderHook(() => useStellarStatus())
    unmount()

    await act(() =>
      Promise.resolve().then(() =>
        resolveFetch({
          ok: true,
          json: () => ({ status: { indicator: 'major', description: 'Late outage' } }),
        })
      )
    )

    expect(result.current.status).toBe('loading')
    expect(result.current.description).toBe('Loading network status...')
  })

  it('does not report an error when the request fails after unmount', async () => {
    let rejectFetch: (reason: Error) => void = () => {}
    mockFetch.mockReturnValue(
      new Promise((_, reject) => {
        rejectFetch = reject
      })
    )
    const { result, unmount } = renderHook(() => useStellarStatus())
    unmount()

    await act(() => Promise.resolve().then(() => rejectFetch(new Error('late failure'))))

    expect(result.current.status).toBe('loading')
    expect(captureError).not.toHaveBeenCalled()
    expect(log).not.toHaveBeenCalled()
  })

  it('treats a status page without an indicator as operational', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => ({ status: { description: 'Quiet day' } }),
    })

    const { result } = renderHook(() => useStellarStatus())

    await waitFor(() => expect(result.current.status).toBe('operational'))
    expect(result.current.description).toBe('Quiet day')
  })

  it('treats a status page without a description as an unknown status', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => ({ status: { indicator: 'minor' } }),
    })

    const { result } = renderHook(() => useStellarStatus())

    await waitFor(() => expect(result.current.status).toBe('degraded'))
    expect(result.current.description).toBe('Unknown status')
  })
})
