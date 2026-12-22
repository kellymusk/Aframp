import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ContactsPage from '../page'

const STORAGE_KEY = 'aframp_contacts'
const ADDRESS_A = 'G' + 'A'.repeat(55)
const ADDRESS_B = 'G' + 'B'.repeat(55)
const ADDRESS_C = 'G' + 'C'.repeat(55)

function seed() {
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify([
      { id: '1', name: 'Sister in London', address: ADDRESS_A, createdAt: '2026-10-01T09:00:00Z' },
      { id: '2', name: 'Supplier', address: ADDRESS_B, createdAt: '2026-10-02T09:00:00Z' },
      { id: '3', name: 'Landlord', address: ADDRESS_C, createdAt: '2026-10-03T09:00:00Z' },
    ])
  )
}

beforeEach(() => {
  window.localStorage.clear()
  jest.restoreAllMocks()
})

describe('ContactsPage search', () => {
  it('does not render a search box when there are no contacts', async () => {
    render(<ContactsPage />)
    await screen.findByText(/no contacts yet/i)
    expect(screen.queryByLabelText('Search contacts')).not.toBeInTheDocument()
  })

  it('filters the contacts list by name as you type', async () => {
    seed()
    const user = userEvent.setup()
    render(<ContactsPage />)
    await screen.findByText('Supplier', { selector: 'p.font-bold' })

    await user.type(screen.getByLabelText('Search contacts'), 'land')

    expect(screen.getByText('Landlord', { selector: 'p.font-bold' })).toBeInTheDocument()
    expect(screen.queryByText('Supplier', { selector: 'p.font-bold' })).not.toBeInTheDocument()
    expect(screen.queryByText('Sister in London', { selector: 'p.font-bold' })).not.toBeInTheDocument()
  })

  it('filters by address, case-insensitively', async () => {
    seed()
    const user = userEvent.setup()
    render(<ContactsPage />)
    await screen.findByText('Supplier', { selector: 'p.font-bold' })

    await user.type(screen.getByLabelText('Search contacts'), ADDRESS_B.toLowerCase())

    expect(screen.getByText('Supplier', { selector: 'p.font-bold' })).toBeInTheDocument()
    expect(screen.queryByText('Landlord', { selector: 'p.font-bold' })).not.toBeInTheDocument()
  })

  it('shows an empty state when no contact matches the search', async () => {
    seed()
    const user = userEvent.setup()
    render(<ContactsPage />)
    await screen.findByText('Supplier', { selector: 'p.font-bold' })

    await user.type(screen.getByLabelText('Search contacts'), 'nonexistent')

    expect(screen.getByText('No contacts match "nonexistent".')).toBeInTheDocument()
    expect(screen.queryByText('Supplier', { selector: 'p.font-bold' })).not.toBeInTheDocument()
  })

  it('clearing the search shows every contact again', async () => {
    seed()
    const user = userEvent.setup()
    render(<ContactsPage />)
    await screen.findByText('Supplier', { selector: 'p.font-bold' })

    const search = screen.getByLabelText('Search contacts')
    await user.type(search, 'land')
    expect(screen.queryByText('Supplier', { selector: 'p.font-bold' })).not.toBeInTheDocument()

    await user.clear(search)
    expect(screen.getByText('Supplier', { selector: 'p.font-bold' })).toBeInTheDocument()
    expect(screen.getByText('Landlord', { selector: 'p.font-bold' })).toBeInTheDocument()
    expect(screen.getByText('Sister in London', { selector: 'p.font-bold' })).toBeInTheDocument()
  })
})
