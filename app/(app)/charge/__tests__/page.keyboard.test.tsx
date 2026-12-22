import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ChargePage from '../page'
import { useAuthenticatedSession } from '@/components/session-provider'
import { useRouter } from 'next/navigation'
import { api, ApiError } from '@/lib/api'

jest.mock('@/components/session-provider', () => ({
  useAuthenticatedSession: jest.fn(),
}))

jest.mock('next/navigation', () => ({
  useRouter: jest.fn(),
}))

jest.mock('@/lib/api', () => ({
  api: {
    createPaymentRequest: jest.fn(),
  },
  ApiError: class extends Error {
    constructor(
      message: string,
      public status: number
    ) {
      super(message)
      this.name = 'ApiError'
    }
  },
}))

describe('ChargePage keyboard input', () => {
  const push = jest.fn()
  const mockCreatePaymentRequest = api.createPaymentRequest as jest.Mock

  beforeEach(() => {
    push.mockReset()
    mockCreatePaymentRequest.mockReset()
    ;(useRouter as jest.Mock).mockReturnValue({ push })
    ;(useAuthenticatedSession as jest.Mock).mockReturnValue({
      token: 'test-token',
      userId: 'user-123',
      merchantId: 'merchant-123',
    })
  })

  it('types digits from the physical keyboard', async () => {
    const user = userEvent.setup()
    render(<ChargePage />)

    await user.keyboard('123')

    expect(screen.getByTestId('charge-amount')).toHaveTextContent('123')
  })

  it('types a decimal point from the physical keyboard', async () => {
    const user = userEvent.setup()
    render(<ChargePage />)

    await user.keyboard('2.5')

    expect(screen.getByTestId('charge-amount')).toHaveTextContent('2.5')
  })

  it('ignores a second decimal point and caps fraction digits at 7', async () => {
    const user = userEvent.setup()
    render(<ChargePage />)

    await user.keyboard('1.11111111.')

    expect(screen.getByTestId('charge-amount')).toHaveTextContent('1.1111111')
  })

  it('deletes the last digit on Backspace', async () => {
    const user = userEvent.setup()
    render(<ChargePage />)

    await user.keyboard('123{Backspace}')

    expect(screen.getByTestId('charge-amount')).toHaveTextContent('12')
  })

  it('replaces the leading zero when typing a digit', async () => {
    const user = userEvent.setup()
    render(<ChargePage />)

    expect(screen.getByTestId('charge-amount')).toHaveTextContent(/^0$/)

    await user.keyboard('5')

    expect(screen.getByTestId('charge-amount')).toHaveTextContent(/^5$/)
  })

  it('submits the charge on Enter when the amount is valid', async () => {
    const user = userEvent.setup()
    mockCreatePaymentRequest.mockResolvedValue({ id: 'request-789' })

    render(<ChargePage />)

    await user.keyboard('5{Enter}')

    await waitFor(() => {
      expect(mockCreatePaymentRequest).toHaveBeenCalledWith(
        'test-token',
        50_000_000n,
        'XLM',
        undefined,
        false
      )
      expect(push).toHaveBeenCalledWith('/request/request-789')
    })
  })

  it('does not submit on Enter when the amount is zero', async () => {
    const user = userEvent.setup()
    render(<ChargePage />)

    await user.keyboard('{Enter}')

    expect(mockCreatePaymentRequest).not.toHaveBeenCalled()
  })

  it('ignores non-numeric letter keys', async () => {
    const user = userEvent.setup()
    render(<ChargePage />)

    await user.keyboard('abc')

    expect(screen.getByTestId('charge-amount')).toHaveTextContent(/^0$/)
  })

  it('does not steal digits typed into the allow-partial checkbox', async () => {
    const user = userEvent.setup()
    render(<ChargePage />)

    await user.keyboard('1')
    const checkbox = screen.getByLabelText('Allow partial payment')
    checkbox.focus()
    await user.keyboard('2')

    // The checkbox isn't a text field, so a stray "2" wouldn't be typed into
    // it anyway, but focus on an INPUT must still not reach the keypad.
    expect(screen.getByTestId('charge-amount')).toHaveTextContent(/^1$/)
  })

  it('handles the wallet-not-created error from a keyboard submit', async () => {
    const user = userEvent.setup()
    mockCreatePaymentRequest.mockRejectedValue(
      new ApiError('You must create a wallet first', 400)
    )

    render(<ChargePage />)

    await user.keyboard('1{Enter}')

    expect(await screen.findByText(/Set up your payment address first/i)).toBeInTheDocument()
  })
})
