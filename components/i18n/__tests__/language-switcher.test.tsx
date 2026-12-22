import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NextIntlClientProvider } from 'next-intl'
import { useRouter } from 'next/navigation'
import { LanguageSwitcher } from '@/components/i18n/language-switcher'
import enMessages from '@/messages/en.json'

jest.mock('next/navigation', () => ({
  useRouter: jest.fn(),
}))

describe('LanguageSwitcher', () => {
  const refresh = jest.fn()

  beforeEach(() => {
    refresh.mockReset()
    ;(useRouter as jest.Mock).mockReturnValue({ refresh })
    document.cookie = 'NEXT_LOCALE=; Max-Age=0; path=/'
    document.documentElement.lang = 'en'
  })

  it('offers English and French and persists the chosen locale', async () => {
    const user = userEvent.setup()
    render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <LanguageSwitcher />
      </NextIntlClientProvider>
    )

    const select = screen.getByRole('combobox', { name: /language/i })
    expect(select).toHaveValue('en')
    expect(screen.getByRole('option', { name: 'English' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Français' })).toBeInTheDocument()

    await user.selectOptions(select, 'fr')

    expect(document.cookie).toContain('NEXT_LOCALE=fr')
    expect(document.documentElement.lang).toBe('fr')
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('does nothing when the current locale is selected again', async () => {
    const user = userEvent.setup()
    render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <LanguageSwitcher />
      </NextIntlClientProvider>
    )

    await user.selectOptions(screen.getByRole('combobox', { name: /language/i }), 'en')

    expect(refresh).not.toHaveBeenCalled()
  })
})
