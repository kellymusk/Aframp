import { render, screen } from '@testing-library/react'
import { NetworkBadge, normalizeWalletNetwork } from '@/components/wallet/network-badge'

describe('normalizeWalletNetwork', () => {
  it.each(['MAINNET', 'mainnet', 'PUBLIC', ' public '])('treats %s as mainnet', (value) => {
    expect(normalizeWalletNetwork(value)).toBe('mainnet')
  })

  it.each(['TESTNET', 'testnet', 'FUTURENET'])('treats %s as testnet', (value) => {
    expect(normalizeWalletNetwork(value)).toBe('testnet')
  })

  it('falls back to the build network for unknown values', () => {
    // NEXT_PUBLIC_STELLAR_NETWORK is unset in tests, so the build is testnet.
    expect(normalizeWalletNetwork('stellar')).toBe('testnet')
    expect(normalizeWalletNetwork(undefined)).toBe('testnet')
  })
})

describe('NetworkBadge', () => {
  it('shows an amber Testnet badge for testnet wallets', () => {
    render(<NetworkBadge network="TESTNET" />)

    const badge = screen.getByTestId('network-badge')
    expect(badge).toHaveTextContent('Testnet')
    expect(badge).toHaveAttribute('data-network', 'testnet')
    expect(badge.className).toContain('text-amber-400')
  })

  it('shows a green Mainnet badge for mainnet wallets', () => {
    render(<NetworkBadge network="PUBLIC" />)

    const badge = screen.getByTestId('network-badge')
    expect(badge).toHaveTextContent('Mainnet')
    expect(badge).toHaveAttribute('data-network', 'mainnet')
    expect(badge.className).toContain('text-green-400')
  })
})
