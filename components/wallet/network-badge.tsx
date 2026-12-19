import { isMainnet } from '@/lib/config/network'
import { cn } from '@/lib/utils'

export type WalletNetwork = 'mainnet' | 'testnet'

/**
 * Map a wallet's network value (as returned by the backend) to the network
 * the UI should advertise. Unknown values fall back to the build's network.
 */
export function normalizeWalletNetwork(network?: string | null): WalletNetwork {
  const value = (network ?? '').trim().toUpperCase()
  if (value === 'MAINNET' || value === 'PUBLIC') return 'mainnet'
  if (value === 'TESTNET' || value === 'FUTURENET') return 'testnet'
  return isMainnet() ? 'mainnet' : 'testnet'
}

interface NetworkBadgeProps {
  /** Network value from the wallet, e.g. "PUBLIC" or "TESTNET". */
  network?: string | null
  className?: string
}

/**
 * Small pill that tells the user whether their wallet is on Stellar mainnet
 * (green) or testnet (amber), so test funds are never mistaken for real money.
 */
export function NetworkBadge({ network, className }: NetworkBadgeProps) {
  const resolved = normalizeWalletNetwork(network)
  const mainnet = resolved === 'mainnet'
  const label = mainnet ? 'Mainnet' : 'Testnet'

  return (
    <span
      data-testid="network-badge"
      data-network={resolved}
      title={
        mainnet
          ? 'This wallet is on Stellar Mainnet — real funds.'
          : 'This wallet is on Stellar Testnet — funds have no real value.'
      }
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        mainnet
          ? 'border-green-500/40 bg-green-500/15 text-green-400'
          : 'border-amber-500/40 bg-amber-500/15 text-amber-400',
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn('size-1.5 rounded-full', mainnet ? 'bg-green-400' : 'bg-amber-400')}
      />
      {label}
    </span>
  )
}
