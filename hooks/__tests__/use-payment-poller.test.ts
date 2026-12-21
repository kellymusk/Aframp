import { act, renderHook, waitFor } from '@testing-library/react'
import { usePaymentPoller } from '../use-payment-poller'
import { api } from '@/lib/api'
import { captureError, log } from '@/lib/observability'
import { toast } from 'sonner'

let mockSession: { token: string; user_id: string } | null = {
  token: 'mock-token',
  user_id: '123',
}

jest.mock('@/lib/api', () => ({
  api: {
    listTransactions: jest.fn(),
  },
}))

jest.mock('@/components/session-provider', () => ({
  useSession: () => ({
    session: mockSession,
    ready: true,
  }),
}))

jest.mock('sonner', () => ({
  toast: {
    success: jest.fn(),
  },
}))

jest.mock('@/lib/observability', () => ({
  captureError: jest.fn(),
  log: jest.fn(),
}))

describe('usePaymentPoller', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.useFakeTimers()
    mockSession = { token: 'mock-token', user_id: '123' }
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('seeds initial fetched payments without triggering duplicate toasts', async () => {
    const mockPayments = [
      {
        id: 'tx-1',
        status: 'confirmed',
        amount_stroops: 10000000n,
        asset: 'cNGN',
      },
    ]
    ;(api.listTransactions as jest.Mock).mockResolvedValueOnce(mockPayments as never)

    renderHook(() => usePaymentPoller(30000))

    await waitFor(() => {
      expect(api.listTransactions).toHaveBeenCalledWith('mock-token', 20)
    })

    // Initial fetch should seed, not toast
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('triggers a toast when a new confirmed payment appears on subsequent polls', async () => {
    const initialPayments = [
      {
        id: 'tx-1',
        status: 'confirmed',
        amount_stroops: 10000000n,
        asset: 'cNGN',
      },
    ]

    const laterPayments = [
      {
        id: 'tx-2',
        status: 'confirmed',
        amount_stroops: 25000000n,
        asset: 'XLM',
      },
      ...initialPayments,
    ]
    ;(api.listTransactions as jest.Mock)
      .mockResolvedValueOnce(initialPayments as never)
      .mockResolvedValueOnce(laterPayments as never)

    renderHook(() => usePaymentPoller(30000))

    // Wait for initial render/poll
    await waitFor(() => {
      expect(api.listTransactions).toHaveBeenCalledTimes(1)
    })

    // Advance timers by 30 seconds for the next poll
    jest.advanceTimersByTime(30000)

    await waitFor(() => {
      expect(api.listTransactions).toHaveBeenCalledTimes(2)
    })

    expect(toast.success).toHaveBeenCalledWith(
      'New payment confirmed!',
      expect.objectContaining({
        description: expect.stringContaining('XLM'),
      })
    )
  })

  it('seeds historical payments again after the session token changes', async () => {
    const firstAccountPayments = [
      {
        id: 'tx-1',
        status: 'confirmed',
        amount_stroops: 10000000n,
        asset: 'cNGN',
      },
    ]
    const secondAccountPayments = [
      {
        id: 'tx-2',
        status: 'confirmed',
        amount_stroops: 25000000n,
        asset: 'XLM',
      },
    ]
    ;(api.listTransactions as jest.Mock)
      .mockResolvedValueOnce(firstAccountPayments as never)
      .mockResolvedValueOnce(secondAccountPayments as never)

    const { rerender } = renderHook(() => usePaymentPoller(30000))

    await waitFor(() => {
      expect(api.listTransactions).toHaveBeenCalledTimes(1)
    })

    mockSession = { token: 'another-token', user_id: '456' }
    rerender()

    await waitFor(() => {
      expect(api.listTransactions).toHaveBeenCalledTimes(2)
    })

    expect(api.listTransactions).toHaveBeenLastCalledWith('another-token', 20)
    expect(toast.success).not.toHaveBeenCalled()
  })

  describe('tab visibility', () => {
    let hidden = false

    beforeAll(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
    })

    afterEach(() => {
      hidden = false
    })

    function setHidden(value: boolean) {
      hidden = value
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'))
      })
    }

    it('skips polls while the tab is hidden', async () => {
      ;(api.listTransactions as jest.Mock).mockResolvedValue([] as never)

      renderHook(() => usePaymentPoller(30000))
      await waitFor(() => expect(api.listTransactions).toHaveBeenCalledTimes(1))

      setHidden(true)
      jest.advanceTimersByTime(30000 * 5)

      expect(api.listTransactions).toHaveBeenCalledTimes(1)
    })

    it('polls once immediately when the tab becomes visible again', async () => {
      ;(api.listTransactions as jest.Mock).mockResolvedValue([] as never)

      renderHook(() => usePaymentPoller(30000))
      await waitFor(() => expect(api.listTransactions).toHaveBeenCalledTimes(1))

      setHidden(true)
      jest.advanceTimersByTime(30000 * 5)
      setHidden(false)

      expect(api.listTransactions).toHaveBeenCalledTimes(2)

      // And the regular interval resumes from there.
      jest.advanceTimersByTime(30000)
      expect(api.listTransactions).toHaveBeenCalledTimes(3)
    })

    it('does not poll on mount while the tab is hidden', () => {
      hidden = true
      ;(api.listTransactions as jest.Mock).mockResolvedValue([] as never)

      renderHook(() => usePaymentPoller(30000))
      jest.advanceTimersByTime(30000 * 2)

      expect(api.listTransactions).not.toHaveBeenCalled()
    })
  })
})
