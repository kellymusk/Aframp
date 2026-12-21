'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { LoadingSpinner } from '@/components/ui/loading-spinner'
import { BalanceFigure } from '@/components/wallet/balance-figure'
import { NetworkBadge } from '@/components/wallet/network-badge'
import { ZarOnramp } from '@/components/onramp/zar-onramp'
import { api, ApiError, type Balance, type Wallet } from '@/lib/api'
import { captureError } from '@/lib/observability'
import { useAuthenticatedSession, useSession } from '@/components/session-provider'

/** Gate the ZAR on-ramp (Ozow flow) behind an env flag so it only renders when enabled. */
const ZAR_ONRAMP_ENABLED = process.env.NEXT_PUBLIC_ZAR_ONRAMP_ENABLED === 'true'

export default function WalletPage() {
  const t = useTranslations('wallet')
  const { token } = useAuthenticatedSession()
  const { me } = useSession()
  const [wallet, setWallet] = useState<Wallet | null>(null)
  const [balances, setBalances] = useState<Balance[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true)
      try {
        setWallet(await api.getWallet(token, signal))
        setError(null)
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        // 400 "no wallet created yet" is the expected state for a new merchant.
        if (cause instanceof ApiError && cause.status === 400) setWallet(null)
        else if (cause instanceof ApiError && cause.status === 0) setError('backend-down')
        else setError(cause instanceof Error ? cause.message : 'load-error')
      } finally {
        setLoading(false)
      }
      try {
        setBalances(await api.getBalances(token, signal))
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        // Non-fatal: the address above is what matters if this fails.
      }
    },
    [token]
  )

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  async function createWallet() {
    const controller = new AbortController()
    setCreating(true)
    setError(null)
    try {
      setWallet(await api.createWallet(token, controller.signal))
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return
      setError(cause instanceof Error ? cause.message : 'create-error')
    } finally {
      setCreating(false)
    }
  }

  async function copyAddress() {
    if (!wallet) return
    try {
      await navigator.clipboard.writeText(wallet.address)
      setError(null)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (clipboardError) {
      // Clipboard API can fail in non-secure contexts or when permissions are denied
      setError('copy-error')
      console.error('Clipboard copy failed:', clipboardError)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <LoadingSpinner />
      </div>
    )
  }

  return (
    <div>
      <header>
        <h1 className="text-2xl font-bold tracking-tight">{t('title')}</h1>
        {(me?.merchant_name ?? me?.name) && (
          <p className="text-dim mt-1 truncate text-sm">
            {me?.merchant_name ?? me?.name}
            {me?.email && ` · ${me.email}`}
          </p>
        )}
      </header>

      <div className="mt-6 max-w-xl space-y-5">
        {error && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>
              {error === 'backend-down'
                ? t('errors.backendDown')
                : error === 'load-error'
                  ? t('errors.load')
                  : error === 'create-error'
                    ? t('errors.create')
                    : error === 'copy-error'
                      ? t('errors.copy')
                      : error}
            </AlertDescription>
          </Alert>
        )}

        {wallet && balances.length > 0 && (
          <section
            aria-live="polite"
            aria-atomic="true"
            aria-label={t('balances')}
            className="bg-panel border-hairline space-y-4 rounded-2xl border p-5"
          >
            <h2 className="text-dim text-xs font-bold tracking-widest uppercase">
              {t('balances')}
            </h2>
            <ul className="space-y-4">
              {balances.map((balance) => (
                <li key={balance.asset}>
                  <BalanceFigure
                    asset={balance.asset}
                    available={balance.available}
                    pending={balance.pending}
                    size="sm"
                  />
                </li>
              ))}
            </ul>
          </section>
        )}

        {wallet ? (
          <section className="bg-panel border-hairline space-y-3 rounded-2xl border p-5">
            <h2 className="text-dim text-xs font-bold tracking-widest uppercase">
              {t('paymentAddress')}
            </h2>
            <p className="bg-raised rounded-xl p-4 text-xs break-all text-white">
              {wallet.address}
            </p>
            <Button variant="outline" onClick={copyAddress} className="w-full">
              {copied ? (
                <>
                  <Check className="size-4" aria-hidden /> {t('copied')}
                </>
              ) : (
                <>
                  <Copy className="size-4" aria-hidden /> {t('copyAddress')}
                </>
              )}
            </Button>
            <p className="text-dim text-xs">{t('addressNote')}</p>
          </section>
        ) : !error ? (
          <section className="bg-panel border-hairline space-y-3 rounded-2xl border p-5">
            <h2 className="text-lg font-bold">{t('setupTitle')}</h2>
            <p className="text-dim text-sm">{t('setupDescription')}</p>
            <Button size="lg" className="w-full" disabled={creating} onClick={createWallet}>
              {creating ? t('creating') : t('createAddress')}
            </Button>
          </section>
        ) : null}

        {wallet && ZAR_ONRAMP_ENABLED && (
          <section aria-label={t('addFunds')} className="space-y-3">
            <h2 className="text-dim text-xs font-bold tracking-widest uppercase">
              {t('addFunds')}
            </h2>
            <ZarOnramp token={token} />
          </section>
        )}
      </div>
    </div>
  )
}
