'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Download } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { LoadingSpinner } from '@/components/ui/loading-spinner'
import { ErrorState } from '@/components/ui/error-state'
import { EmptyStateIllustration } from '@/components/ui/empty-state-illustration'
import { api, ApiError, type Payment, type PaymentStatus, type Refund } from '@/lib/api'
import { formatStroops, parseAmountToStroops } from '@/lib/money'
import {
  filterByDateRange,
  filterPaymentsByDateRange,
  filterPaymentsByStatus,
  searchPayments,
  searchRefunds,
} from '@/lib/transaction-filters'
import { useAuthenticatedSession } from '@/components/session-provider'
import { formatDateTime } from '@/lib/format-date'
import { PAYMENT_STATUS_LABEL, paymentStatusVariant } from '@/lib/payment-status'
import { downloadCsv, toCsv } from '@/lib/csv'

const EXPLORER_BASE = `https://stellar.expert/explorer/${
  process.env.NEXT_PUBLIC_STELLAR_NETWORK === 'PUBLIC' ? 'public' : 'testnet'
}/tx`

const STATUS_LABEL = PAYMENT_STATUS_LABEL

const FILTERABLE_STATUSES: PaymentStatus[] = ['detected', 'verified', 'confirmed', 'failed']

function toValidStatus(raw: string | null): PaymentStatus | 'all' {
  return raw && (FILTERABLE_STATUSES as string[]).includes(raw) ? (raw as PaymentStatus) : 'all'
}

function DebouncedSearchInput({
  value,
  onSearch,
}: {
  value: string
  onSearch: (query: string) => void
}) {
  const [query, setQuery] = useState(value)

  // Reset the visible text when the applied search changes from outside this
  // input (e.g. the URL changed via browser back/forward).
  useEffect(() => {
    setQuery(value)
  }, [value])

  useEffect(() => {
    const timeout = window.setTimeout(() => onSearch(query), 250)
    return () => window.clearTimeout(timeout)
  }, [onSearch, query])

  return (
    <Input
      id="transaction-search"
      type="search"
      placeholder="Hash, wallet, payment ID, recipient, or asset"
      value={query}
      onChange={(event) => setQuery(event.target.value)}
    />
  )
}

export default function TransactionsPage() {
  const { token } = useAuthenticatedSession()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [payments, setPayments] = useState<Payment[] | null>(null)
  const [refunds, setRefunds] = useState<Refund[]>([])
  const [refundingId, setRefundingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refundNotice, setRefundNotice] = useState<string | null>(null)
  const [refundDialogOpen, setRefundDialogOpen] = useState(false)
  const [refundTarget, setRefundTarget] = useState<Payment | null>(null)
  const [refundAmount, setRefundAmount] = useState('')
  const [refundRecipient, setRefundRecipient] = useState('')
  const [refundReason, setRefundReason] = useState('')
  const [refundFormError, setRefundFormError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') ?? '')
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | 'all'>(() =>
    toValidStatus(searchParams.get('status'))
  )
  const [fromDate, setFromDate] = useState(() => searchParams.get('from') ?? '')
  const [toDate, setToDate] = useState(() => searchParams.get('to') ?? '')

  // Tracks the latest searchParams without making the write-back effect
  // below re-run merely because the URL changed (it reacts to the local
  // filter state instead, see that effect's comment).
  const searchParamsRef = useRef(searchParams)
  searchParamsRef.current = searchParams

  // URL -> local state: picks up the initial load and external navigation
  // (browser back/forward) alike.
  useEffect(() => {
    setSearchQuery(searchParams.get('q') ?? '')
    setStatusFilter(toValidStatus(searchParams.get('status')))
    setFromDate(searchParams.get('from') ?? '')
    setToDate(searchParams.get('to') ?? '')
  }, [searchParams])

  // Local state -> URL. Deliberately excludes `searchParams` from the
  // dependency list: reacting to it here too would run this effect with a
  // stale closure over the filter state on the very render that an external
  // navigation lands on, re-applying the old filters and fighting back/
  // forward. The effect above always resolves that render's local state to
  // match the new URL first, and this effect then runs once state settles.
  useEffect(() => {
    const params = new URLSearchParams()
    if (searchQuery) params.set('q', searchQuery)
    if (statusFilter !== 'all') params.set('status', statusFilter)
    if (fromDate) params.set('from', fromDate)
    if (toDate) params.set('to', toDate)
    const next = params.toString()
    if (next === searchParamsRef.current.toString()) return
    router.replace(next ? `${pathname}?${next}` : pathname, { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, statusFilter, fromDate, toDate, pathname, router])

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setError(null)
      try {
        const [nextPayments, nextRefunds] = await Promise.all([
          api.listTransactions(token, 50, signal),
          api.listRefunds(token, 20, signal),
        ])
        setPayments(nextPayments)
        setRefunds(nextRefunds)
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        if (cause instanceof ApiError && cause.status === 0) {
          setError('backend-down')
          return
        }
        setError(cause instanceof Error ? cause.message : 'Could not load your payments')
      }
    },
    [token]
  )

  const openRefundDialog = useCallback((payment: Payment) => {
    setRefundTarget(payment)
    setRefundAmount('')
    setRefundRecipient(payment.wallet_address)
    setRefundReason('')
    setRefundFormError(null)
    setRefundDialogOpen(true)
  }, [])

  const handleRefund = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault()
      if (!refundTarget) return

      const cleanedAmount = refundAmount.trim()
      const cleanedRecipient = refundRecipient.trim()
      const cleanedReason = refundReason.trim()
      const amountStroops = parseAmountToStroops(cleanedAmount)

      if (!cleanedAmount || !amountStroops) {
        setRefundFormError('Enter a valid refund amount.')
        return
      }

      if (amountStroops <= 0n) {
        setRefundFormError('Refund amount must be greater than zero.')
        return
      }

      if (amountStroops > refundTarget.amount_stroops) {
        setRefundFormError('Refund amount cannot exceed the original payment amount.')
        return
      }

      if (!cleanedRecipient) {
        setRefundFormError('Recipient address is required.')
        return
      }

      setRefundingId(refundTarget.id)
      setRefundFormError(null)
      try {
        const refund = await api.createRefund(
          token,
          refundTarget.id,
          amountStroops,
          cleanedRecipient,
          cleanedReason || undefined
        )
        setRefundNotice(
          `Refund requested successfully for ${formatStroops(refund.amount_stroops)} ${refund.asset}.`
        )
        setRefundDialogOpen(false)
        setRefundTarget(null)
        setRefundAmount('')
        setRefundRecipient('')
        setRefundReason('')
        setRefunds((current) => [refund, ...current])
        await load()
      } catch (cause) {
        setRefundFormError(
          cause instanceof Error ? cause.message : 'Could not create the refund request'
        )
      } finally {
        setRefundingId(null)
      }
    },
    [load, refundAmount, refundRecipient, refundReason, refundTarget, token]
  )

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  const filteredPayments = useMemo(() => {
    if (!payments) return []
    const searched = searchPayments(payments, searchQuery)
    const statusFiltered = filterPaymentsByStatus(searched, statusFilter)
    return filterPaymentsByDateRange(statusFiltered, fromDate, toDate)
  }, [payments, searchQuery, statusFilter, fromDate, toDate])

  const filteredRefunds = useMemo(() => {
    const searched = searchRefunds(refunds, searchQuery)
    return filterByDateRange(searched, fromDate, toDate)
  }, [refunds, searchQuery, fromDate, toDate])

  const exportCsv = () => {
    const csv = toCsv(
      ['Date', 'Amount', 'Asset', 'Status', 'Transaction hash', 'From wallet'],
      filteredPayments.map((payment) => [
        payment.created_at,
        formatStroops(payment.amount_stroops).replace(/,/g, ''),
        payment.asset,
        STATUS_LABEL[payment.status] ?? payment.status,
        payment.tx_hash,
        payment.wallet_address,
      ])
    )
    downloadCsv(`aframp-payments-${new Date().toISOString().slice(0, 10)}.csv`, csv)
  }

  if (error)
    return (
      <ErrorState
        message={
          error === 'backend-down'
            ? "We can't connect to the payment server right now. Please try again in a moment."
            : error
        }
        onRetry={() => void load()}
      />
    )
  if (!payments) {
    return (
      <div className="flex justify-center py-16">
        <LoadingSpinner />
      </div>
    )
  }

  return (
    <div>
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight">Payments</h1>
          {filteredPayments.length > 0 && (
            <Button type="button" variant="outline" size="sm" onClick={exportCsv}>
              <Download className="size-4" aria-hidden />
              Export CSV
            </Button>
          )}
        </div>
        {refundNotice && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
            {refundNotice}
          </div>
        )}
      </header>

      {payments.length > 0 && (
        <div className="mt-6 grid gap-3 sm:grid-cols-4">
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="transaction-search">Search</Label>
            <DebouncedSearchInput value={searchQuery} onSearch={setSearchQuery} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="transaction-status">Payment status</Label>
            <select
              id="transaction-status"
              className="border-hairline bg-panel h-9 w-full rounded-md border px-2 text-sm"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as PaymentStatus | 'all')}
            >
              <option value="all">All</option>
              {FILTERABLE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABEL[status]}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="transaction-from">From</Label>
              <Input
                id="transaction-from"
                type="date"
                value={fromDate}
                onChange={(event) => setFromDate(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="transaction-to">To</Label>
              <Input
                id="transaction-to"
                type="date"
                value={toDate}
                onChange={(event) => setToDate(event.target.value)}
              />
            </div>
          </div>
        </div>
      )}

      {payments.length === 0 ? (
        <div className="mt-6 flex flex-col items-center gap-3 py-12 text-center">
          <EmptyStateIllustration variant="empty" className="size-20" />
          <p className="text-dim text-sm">
            No payments yet. Charge a customer and they&apos;ll show up here.
          </p>
        </div>
      ) : (
        <ul className="border-hairline mt-6 divide-y">
          {filteredPayments.map((payment) => (
            <li key={payment.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0 space-y-1">
                <p className="text-base font-bold tabular-nums text-white">
                  {formatStroops(payment.amount_stroops)} {payment.asset}
                </p>
                <p className="text-dim text-xs">
                  {formatDateTime(payment.created_at)} ·{' '}
                  <a
                    href={`${EXPLORER_BASE}/${payment.tx_hash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-bright underline underline-offset-2"
                  >
                    Receipt
                  </a>
                </p>
              </div>
              <div className="flex items-center gap-2">
                {payment.status === 'confirmed' && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-dim"
                    onClick={() => openRefundDialog(payment)}
                    disabled={refundingId === payment.id}
                  >
                    {refundingId === payment.id ? 'Refunding…' : 'Refund'}
                  </Button>
                )}
                <Badge
                  variant={paymentStatusVariant(payment.status)}
                  role="status"
                  aria-live="polite"
                  aria-label={`Payment status: ${STATUS_LABEL[payment.status] ?? payment.status}`}
                >
                  {STATUS_LABEL[payment.status] ?? payment.status}
                </Badge>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={refundDialogOpen}
        onOpenChange={(open) => {
          setRefundDialogOpen(open)
          if (!open) {
            setRefundTarget(null)
            setRefundAmount('')
            setRefundRecipient('')
            setRefundReason('')
            setRefundFormError(null)
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Refund payment</DialogTitle>
            <DialogDescription>
              Enter the refund amount and recipient for this confirmed payment.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRefund} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="refund-amount">Refund amount</Label>
              <Input
                id="refund-amount"
                type="text"
                inputMode="decimal"
                placeholder={`Up to ${formatStroops(refundTarget?.amount_stroops ?? 0n)} ${refundTarget?.asset ?? ''}`}
                value={refundAmount}
                onChange={(event) => setRefundAmount(event.target.value)}
                aria-invalid={Boolean(refundFormError)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="refund-recipient">Recipient address</Label>
              <Input
                id="refund-recipient"
                type="text"
                value={refundRecipient}
                onChange={(event) => setRefundRecipient(event.target.value)}
                aria-invalid={Boolean(refundFormError)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="refund-reason">Reason (optional)</Label>
              <Textarea
                id="refund-reason"
                value={refundReason}
                onChange={(event) => setRefundReason(event.target.value)}
                rows={3}
                placeholder="Customer requested a refund"
              />
            </div>
            {refundFormError && <p className="text-sm text-destructive">{refundFormError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRefundDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={refundingId !== null || !refundTarget}>
                {refundingId === refundTarget?.id ? 'Refunding…' : 'Confirm refund'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <section className="mt-8 space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Refunds</h2>
          <p className="text-dim text-sm">
            Search and date filters apply here. Payment status applies only to payments.
          </p>
        </div>
        {refunds.length === 0 ? (
          <p className="text-dim text-sm">No refunds yet.</p>
        ) : filteredRefunds.length === 0 ? (
          <p className="text-dim text-sm">No refunds match the current filters.</p>
        ) : (
          <ul className="border-hairline divide-y rounded-2xl border">
            {filteredRefunds.map((refund) => (
              <li
                key={refund.id}
                className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
              >
                <span className="tabular-nums font-medium">
                  {formatStroops(refund.amount_stroops)} {refund.asset}
                </span>
                <Badge
                  variant={refund.status === 'completed' ? 'default' : 'secondary'}
                  role="status"
                  aria-live="polite"
                  aria-label={`Refund status: ${refund.status}`}
                >
                  {refund.status}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
