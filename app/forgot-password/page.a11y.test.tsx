import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'jest-axe'
import { api } from '@/lib/api'
import ForgotPasswordPage from './page'

jest.mock('@/lib/api', () => {
  const actual = jest.requireActual('@/lib/api')
  return {
    ...actual,
    api: {
      requestPasswordReset: jest.fn(),
      confirmPasswordReset: jest.fn(),
    },
  }
})

const mockRequest = api.requestPasswordReset as jest.Mock
const mockConfirm = api.confirmPasswordReset as jest.Mock

async function reachCodeStep(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/^email$/i), 'hello@acme.com')
  await user.click(screen.getByRole('button', { name: /send code/i }))
  return screen.findByLabelText(/6-digit code/i)
}

beforeEach(() => {
  mockRequest.mockReset().mockResolvedValue({ challenge_id: 'chal-1', expires_in_secs: 600 })
  mockConfirm.mockReset().mockResolvedValue(undefined)
})

describe('ForgotPasswordPage accessibility', () => {
  it('has no violations on the email step', async () => {
    const { container } = render(<ForgotPasswordPage />)

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations when the email is rejected', async () => {
    const user = userEvent.setup()
    const { container } = render(<ForgotPasswordPage />)
    await user.click(screen.getByRole('button', { name: /send code/i }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email address.')

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations on the code and new password step', async () => {
    const user = userEvent.setup()
    const { container } = render(<ForgotPasswordPage />)
    await reachCodeStep(user)

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations when the code is rejected', async () => {
    const user = userEvent.setup()
    const { container } = render(<ForgotPasswordPage />)
    await reachCodeStep(user)
    await user.click(screen.getByRole('button', { name: /update password/i }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the 6-digit code.')

    expect(await axe(container)).toHaveNoViolations()
  })

  it('has no violations once the password is updated', async () => {
    const user = userEvent.setup()
    const { container } = render(<ForgotPasswordPage />)
    await user.type(await reachCodeStep(user), '123456')
    await user.type(screen.getByLabelText(/^new password$/i), 'a-much-longer-passphrase')
    await user.type(screen.getByLabelText(/confirm new password/i), 'a-much-longer-passphrase')
    await user.click(screen.getByRole('button', { name: /update password/i }))
    await screen.findByRole('heading', { name: /password updated/i })

    expect(await axe(container)).toHaveNoViolations()
  })
})
