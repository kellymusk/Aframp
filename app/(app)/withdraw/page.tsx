'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { LoadingSpinner } from '@/components/ui/loading-spinner'
import type { WithdrawalConfirmation } from '@/components/withdraw/confirm-withdrawal-dialog'
import { WithdrawKycGate } from '@/components/withdraw/withdraw-kyc-gate'
import { WithdrawForm } from '@/components/withdraw/withdraw-form'
import { WithdrawNotices } from '@/components/withdraw/withdraw-notices'
import { RecentWithdrawals } from '@/components/withdraw/recent-withdrawals'
import { api, ApiError, type Balance, type Withdrawal, type WithdrawalStatus } from '@/lib/api'
import { formatStroops, parseAmountToStroops } from '@/lib/money'
import { useAuthenticatedSession, useSession } from '@/components/session-provider'
import {
  getBankOptions,
  getWithdrawableAssets,
  getWithdrawalAssetConfig,
  validateWithdrawal,
  type WithdrawalAsset,
} from '@/lib/withdraw'
import { NIGERIA_BANKS, type Bank } from '@/lib/banks'
import {
  detectWithdrawalChanges,
  hasActiveWithdrawal,
  showSystemNotification,
  snapshotStatuses,
  type WithdrawalNotice,
} from '@/lib/withdrawal-notifications'

// The confirmation dialog only opens after the form is submitted, so keep the
// Radix alert-dialog code out of the route's initial JavaScript.
const ConfirmWithdrawalDialog = dynamic(
  () =>
    import('@/components/withdraw/confirm-withdrawal-dialog').then(
      (mod) => mod.ConfirmWithdrawalDialog
    ),
  { ssr: false }
)

const PAGE_SIZE = 20
const POLL_INTERVAL_MS = 10_000

export default function WithdrawPage() {
  const { token } = useAuthenticatedSession()
  const { me, meLoading, meError } = useSession()
  const [balances, setBalances] = useState<Balance[] | null>(null)
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([])
  const [asset, setAsset] = useState<WithdrawalAsset>('cNGN')
  const [amount, setAmount] = useState('')
  const [bankCode, setBankCode] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [notices, setNotices] = useState<WithdrawalNotice[]>([])
  const [nigeriaBanks, setNigeriaBanks] = useState<Bank[]>(NIGERIA_BANKS)
  const [banksLoading, setBanksLoading] = useState(false)

  useEffect(() => {
    let isMounted = true
    async function loadBanks() {
      setBanksLoading(true)
      try {
        const res = await fetch('/api/banks')
        if (!res.ok) throw new Error('Failed to fetch banks')
        const json = await res.json()
        const list = Array.isArray(json) ? json : json?.data
        if (Array.isArray(list) && list.length > 0 && isMounted) {
          setNigeriaBanks(
            list.map((b: { code: string | number; name: string }) => ({
              code: String(b.code),
              name: String(b.name),
            }))
          )
        }
      } catch {
        if (isMounted) {
          setNigeriaBanks(NIGERIA_BANKS)
        }
      } finally {
        if (isMounted) {
          setBanksLoading(false)
        }
      }
    }

    void loadBanks()
    return () => {
      isMounted = false
    }
  }, [])

  const [limit, setLimit] = useState(PAGE_SIZE)
  const [loadingMore, setLoadingMore] = useState(false)
  // The API only takes a limit, so a full page back means there may be older entries.
  const hasMore = withdrawals.length >= limit

  const [confirmation, setConfirmation] = useState<WithdrawalConfirmation | null>(null)

  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const [nextBalances, nextWithdrawals] = await Promise.all([
          api.getBalances(token, signal),
          api.listWithdrawals(token, limit, signal),
        ])
        setBalances(nextBalances)
        setWithdrawals(nextWithdrawals)
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        if (cause instanceof ApiError && cause.status === 0) {
          setError('backend-down')
          setBalances([])
          return
        }
        setError(cause instanceof Error ? cause.message : 'Could not load your cash-out details')
        setBalances([])
      }
    },
    [token, limit]
  )

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  // Remember each withdrawal's last status so a pending → paid/failed
  // transition can be announced, whether it lands via polling or a reload.
  const seenStatuses = useRef<Map<string, WithdrawalStatus> | null>(null)
  useEffect(() => {
    if (seenStatuses.current) {
      const changes = detectWithdrawalChanges(seenStatuses.current, withdrawals)
      if (changes.length > 0) {
        setNotices((current) => [...changes, ...current])
        changes.forEach((notice) => void showSystemNotification(notice))
      }
    }
    seenStatuses.current = snapshotStatuses(withdrawals)
  }, [withdrawals])

  // Keep checking while a cash-out is still with the provider, so the merchant
  // hears the outcome without reopening the page.
  const active = hasActiveWithdrawal(withdrawals)
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => {
      api
        .listWithdrawals(token, limit)
        .then(setWithdrawals)
        .catch(() => {
          // Transient; the next tick retries.
        })
    }, POLL_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [active, token, limit])

  async function loadMore() {
    const nextLimit = limit + PAGE_SIZE
    setLoadingMore(true)
    try {
      setWithdrawals(await api.listWithdrawals(token, nextLimit))
      setLimit(nextLimit)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load older cash-outs')
    } finally {
      setLoadingMore(false)
    }
  }

  const withdrawableAssets = useMemo(() => getWithdrawableAssets(balances ?? []), [balances])
  const config = getWithdrawalAssetConfig(asset)
  const available = balances?.find((balance) => balance.asset === asset)?.available ?? 0n
  const stroops = parseAmountToStroops(amount)

  const selectAsset = useCallback((next: WithdrawalAsset) => {
    setAsset(next)
    setAmount('')
    setBankCode('')
    setAccountNumber('')
  }, [])

  // If the selected asset no longer has a balance (e.g. after a cash-out), fall
  // back to the first asset the merchant can still cash out.
  useEffect(() => {
    if (withdrawableAssets.length > 0 && !withdrawableAssets.includes(asset)) {
      selectAsset(withdrawableAssets[0])
    }
  }, [withdrawableAssets, asset, selectAsset])

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const bankOptions = asset === 'cNGN' ? nigeriaBanks : getBankOptions(asset)
    const problem = validateWithdrawal(
      stroops,
      config,
      available,
      bankCode,
      accountNumber,
      bankOptions
    )
    if (problem) {
      setError(problem)
      return
    }

    const bankName = bankOptions.find((bank) => bank.code === bankCode)?.name ?? bankCode
    setError(null)
    setConfirmation({ amount: stroops!, asset, bankCode, bankName, accountNumber })
  }

  async function confirmWithdrawal() {
    if (!confirmation) return

    const request = confirmation
    setConfirmation(null)
    setSubmitting(true)
    setError(null)
    try {
      await api.createWithdrawal(
        token,
        request.amount,
        request.bankCode,
        request.accountNumber,
        request.asset
      )
      setAmount('')
      setBankCode('')
      setAccountNumber('')
      await load()
    } catch (cause) {
      // A 502 carries Paystack's own message — show it rather than a generic one.
      setError(cause instanceof Error ? cause.message : 'Cash-out failed')
    } finally {
      setSubmitting(false)
    }
  }

  // A failed /me leaves `me` null; fall through so the error below is shown.
  const profileError = !meError
    ? null
    : meError instanceof ApiError && meError.status === 0
      ? 'backend-down'
      : meError instanceof Error
        ? meError.message
        : 'Could not load your cash-out details'
  const shownError = error ?? profileError

  if (!balances || meLoading) {
    return (
      <div className="flex justify-center py-16">
        <LoadingSpinner />
      </div>
    )
  }

  if (me && me.kyc_status !== 'approved') {
    return <WithdrawKycGate kycStatus={me.kyc_status} />
  }

  return (
    <div>
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Cash out</h1>
        <p className="text-dim mt-1 text-sm">
          {formatStroops(available)} {asset} available
        </p>
      </header>

      <div className="mt-6 max-w-xl space-y-5">
        <WithdrawNotices
          notices={notices}
          onDismiss={(id) => setNotices((current) => current.filter((n) => n.id !== id))}
        />

        {withdrawableAssets.length === 0 && (
          <Alert>
            <AlertDescription>
              You have no balance to cash out yet. Payments currently arrive as XLM, which
              doesn&apos;t have a cash-out route — that opens up once your payments go live.
            </AlertDescription>
          </Alert>
        )}

        <WithdrawForm
          asset={asset}
          amount={amount}
          bankCode={bankCode}
          accountNumber={accountNumber}
          available={available}
          withdrawableAssets={withdrawableAssets}
          banks={asset === 'cNGN' ? nigeriaBanks : getBankOptions(asset)}
          banksLoading={banksLoading}
          submitting={submitting}
          error={shownError}
          onAssetChange={selectAsset}
          onAmountChange={setAmount}
          onBankCodeChange={setBankCode}
          onAccountNumberChange={setAccountNumber}
          onSubmit={submit}
        />

        {confirmation && (
          <ConfirmWithdrawalDialog
            confirmation={confirmation}
            submitting={submitting}
            onCancel={() => setConfirmation(null)}
            onConfirm={() => void confirmWithdrawal()}
          />
        )}

        <RecentWithdrawals
          withdrawals={withdrawals}
          banks={asset === 'cNGN' ? nigeriaBanks : getBankOptions(asset)}
          hasMore={hasMore}
          loadingMore={loadingMore}
          onLoadMore={loadMore}
        />
      </div>
    </div>
  )
}
