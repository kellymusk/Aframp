'use client'

import { use, useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import QRCode from 'react-qr-code'
import { Ban, Check, Clock, Copy, Download, Share2, TriangleAlert } from 'lucide-react'
import { AframpMark } from '@/components/brand/aframp-mark'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { LoadingSpinner } from '@/components/ui/loading-spinner'
import { ErrorState } from '@/components/ui/error-state'
import { api, ApiError, type PaymentRequest } from '@/lib/api'
import { downloadBlob } from '@/lib/download'
import { formatStroops } from '@/lib/money'
import { useOptionalSession } from '@/components/session-provider'

/** The backend confirms a deposit within one Horizon poll cycle (60s default). */
const POLL_INTERVAL_MS = 3000

/** Generic title used before the request loads, on errors, and for invalid ids. */
const GENERIC_TITLE = 'Payment request · Aframp'

/** Stop polling after this many consecutive failed loads. */
const MAX_CONSECUTIVE_ERRORS = 3

/** Upper bound for the error backoff delay. */
const MAX_BACKOFF_MS = 30000

/** Delay before the next poll after `errors` consecutive failures: 6s, 12s, … capped. */
function errorBackoffMs(errors: number): number {
  return Math.min(POLL_INTERVAL_MS * 2 ** errors, MAX_BACKOFF_MS)
}

function secondsUntil(iso: string): number {
  return Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / 1000))
}

function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

/** One labelled value the customer has to enter exactly, with a copy button. */
function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard blocked (e.g. insecure context): the value stays selectable.
    }
  }

  return (
    <>
      <dt className="text-foreground text-xs font-medium">{label}</dt>
      <dd className="mb-2 flex items-start justify-between gap-3">
        <span className="font-heading min-w-0 break-all text-xs select-all">{value}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 gap-1.5"
          onClick={() => void copy()}
          aria-label={copied ? `${label} copied` : `Copy ${label.toLowerCase()}`}
        >
          {copied ? (
            <Check className="size-3.5" aria-hidden />
          ) : (
            <Copy className="size-3.5" aria-hidden />
          )}
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </dd>
    </>
  )
}

/** Lets the merchant hand the page to a customer on another device. */
function ShareLink({ amount }: { amount: string }) {
  const [copied, setCopied] = useState(false)
  const [canShare, setCanShare] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // navigator.share only exists in the browser, so check after mount.
  useEffect(() => {
    setCanShare(typeof navigator.share === 'function')
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard blocked (e.g. insecure context): the URL is still in the address bar.
    }
  }

  const share = async () => {
    try {
      await navigator.share({ title: `Pay ${amount}`, url: window.location.href })
    } catch {
      // The customer dismissed the share sheet, or sharing isn't allowed here.
    }
  }

  return (
    <div className="flex gap-2">
      <Button
        type="button"
        variant="outline"
        className="flex-1 gap-1.5"
        onClick={() => void copy()}
        aria-label={copied ? 'Payment link copied' : 'Copy payment link'}
      >
        {copied ? (
          <Check className="size-4" aria-hidden />
        ) : (
          <Copy className="size-4" aria-hidden />
        )}
        {copied ? 'Copied' : 'Copy payment link'}
      </Button>
      {canShare && (
        <Button
          type="button"
          variant="outline"
          className="flex-1 gap-1.5"
          onClick={() => void share()}
        >
          <Share2 className="size-4" aria-hidden />
          Share
        </Button>
      )}
    </div>
  )
}

export default function PaymentRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [request, setRequest] = useState<PaymentRequest | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [remaining, setRemaining] = useState(0)
  const session = useOptionalSession()?.session ?? null
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const qrContainerRef = useRef<HTMLDivElement>(null)

  // #1434: react-qr-code renders a plain <svg> — serialize it directly
  // rather than round-tripping through a <canvas>, which avoids an
  // async image-load step and keeps the download crisp at any size.
  const downloadQr = useCallback(() => {
    const svg = qrContainerRef.current?.querySelector('svg')
    if (!svg) return
    const serialized = new XMLSerializer().serializeToString(svg)
    const blob = new Blob([serialized], { type: 'image/svg+xml' })
    downloadBlob(blob, `payment-request-${id}.svg`)
  }, [id])

  const cancelRequest = async () => {
    if (!session) return
    setCancelling(true)
    setCancelError(null)
    try {
      setRequest(await api.cancelPaymentRequest(session.token, id))
    } catch (cause) {
      setCancelError(cause instanceof Error ? cause.message : 'Could not cancel this request')
    } finally {
      setCancelling(false)
    }
  }

  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const next = await api.getPaymentRequest(id, signal)
        setRequest(next)
        setError(null)
        return next
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === 'AbortError') return null
        if (cause instanceof ApiError && cause.status === 0) {
          // Backend is temporarily unreachable — surface the error but do NOT
          // throw, so the polling loop can schedule another tick and recover.
          setError('backend-down')
          return null
        }
        setError(cause instanceof Error ? cause.message : 'Could not load this charge')
        return null
      }
    },
    [id]
  )

  // Poll while the customer hasn't paid yet; stop as soon as it settles.
  // Polling pauses while the tab is hidden and refreshes immediately when the
  // tab becomes visible again. Consecutive failures back off exponentially.
  useEffect(() => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    let consecutiveErrors = 0
    // Set once the request settles or we give up after repeated errors.
    let done = false
    let inFlight = false

    const schedule = (delayMs: number) => {
      clearTimeout(timer)
      timer = undefined
      // While hidden, don't schedule; the visibilitychange handler resumes.
      if (done || document.hidden) return
      timer = setTimeout(tick, delayMs)
    }

    const tick = async () => {
      if (inFlight || done) return
      inFlight = true
      const next = await load(controller.signal)
      inFlight = false
      if (controller.signal.aborted) return

      if (next) {
        // Successful load — reset the backoff counter.
        consecutiveErrors = 0
        if (next.status !== 'pending') {
          done = true
          return
        }
        schedule(POLL_INTERVAL_MS)
        return
      }

      consecutiveErrors += 1
      if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
        // Give up polling and let the user retry manually.
        done = true
        setError('backend-down')
        return
      }
      schedule(errorBackoffMs(consecutiveErrors))
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearTimeout(timer)
        timer = undefined
        return
      }
      // Back in view: refresh right away instead of waiting out the interval.
      clearTimeout(timer)
      timer = undefined
      void tick()
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    void tick()

    return () => {
      controller.abort()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [load])

  // Separate 1s ticker so the countdown moves independently of the poll.
  useEffect(() => {
    if (!request || request.status !== 'pending') return
    setRemaining(secondsUntil(request.expires_at))
    const timer = setInterval(() => setRemaining(secondsUntil(request.expires_at)), 1000)
    return () => clearInterval(timer)
  }, [request])

  // Keep the browser tab title in sync with the loaded request. Never include
  // anything from an unloaded/invalid id, so errors fall back to the generic title.
  useEffect(() => {
    const merchant = request?.merchant_name?.trim()
    document.title = merchant ? `Pay ${merchant} · Aframp` : GENERIC_TITLE
  }, [request])

  useEffect(() => {
    return () => {
      document.title = GENERIC_TITLE
    }
  }, [])

  if (error && !request) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-6">
        <ErrorState
          message={
            error === 'backend-down'
              ? "We can't connect to the payment server right now. Please try again in a moment."
              : error
          }
          onRetry={() => void load()}
        />
      </main>
    )
  }

  if (!request) {
    return (
      <main className="flex min-h-dvh items-center justify-center">
        <LoadingSpinner />
      </main>
    )
  }

  const amount = `${formatStroops(request.amount_stroops)} ${request.asset}`
  const paidAmount = request.amount_paid_stroops ?? 0n
  const paidRatio =
    request.amount_stroops > 0n ? Number((paidAmount * 100n) / request.amount_stroops) : 0
  const hasPartialPayment = request.allow_partial || paidAmount > 0n
  const isOwner = !!session && session.merchantId === request.merchant_id

  if (request.status === 'paid') {
    return (
      <main className="font-brand mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-6 text-center">
        <div className="bg-primary/15 text-primary flex size-20 items-center justify-center rounded-full">
          <Check className="size-10" aria-hidden />
        </div>
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight">Payment received</h1>
          <p className="text-3xl font-semibold tabular-nums">{amount}</p>
        </div>
        <Button asChild size="lg" className="w-full">
          <Link href="/charge">New charge</Link>
        </Button>
      </main>
    )
  }

  if (request.status === 'cancelled') {
    return (
      <main className="font-brand mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-6 text-center">
        <div className="bg-muted text-muted-foreground flex size-20 items-center justify-center rounded-full">
          <Ban className="size-10" aria-hidden />
        </div>
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight">Request cancelled</h1>
          <p className="text-muted-foreground text-sm">
            This request for {amount} was cancelled. Please don&apos;t pay it.
          </p>
        </div>
        {session && (
          <Button asChild size="lg" className="w-full">
            <Link href="/charge">Start a new charge</Link>
          </Button>
        )}
      </main>
    )
  }

  if (request.status === 'expired') {
    return (
      <main className="font-brand mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 px-6 text-center">
        <div className="bg-muted text-muted-foreground flex size-20 items-center justify-center rounded-full">
          <Clock className="size-10" aria-hidden />
        </div>
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight">Charge expired</h1>
          <p className="text-muted-foreground text-sm">
            Nobody paid {amount} before the code ran out.
          </p>
        </div>
        <Button asChild size="lg" className="w-full">
          <Link href="/charge">Start a new charge</Link>
        </Button>
      </main>
    )
  }

  return (
    <main className="font-brand mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6 py-10">
      <div className="flex items-center justify-center gap-2">
        <AframpMark className="size-7" />
        <span className="text-sm font-bold tracking-tight">Aframp</span>
      </div>
      <header className="space-y-1 text-center">
        <p className="text-muted-foreground text-xs font-medium tracking-widest uppercase">
          {request.sep7_uri ? 'Ask your customer to scan' : 'Ask your customer to pay'}
        </p>
        {request.merchant_name && (
          <p className="text-base font-medium">Paying {request.merchant_name}</p>
        )}
        <h1 className="font-display text-4xl font-semibold tracking-tight tabular-nums">
          {amount}
        </h1>
      </header>

      {error && (
        <Alert>
          <TriangleAlert className="size-4" aria-hidden />
          <AlertDescription>
            {error === 'backend-down'
              ? "Can't reach the payment server — retrying automatically. The QR code is still valid."
              : error}
          </AlertDescription>
        </Alert>
      )}

      {request.sep7_uri ? (
        <div className="flex flex-col items-center gap-3">
          <div ref={qrContainerRef} className="rounded-3xl bg-white p-5 shadow-sm">
            <QRCode
              value={request.sep7_uri}
              size={224}
              level="M"
              title={`Pay ${amount} to ${request.address}`}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={downloadQr}
            aria-label={`Download QR code for the ${amount} payment request`}
          >
            <Download className="size-4" aria-hidden />
            Download QR
          </Button>
        </div>
      ) : (
        <Alert>
          <TriangleAlert className="size-4" aria-hidden />
          <AlertDescription>
            No scannable code for {request.asset} yet. The customer must send {amount} to the
            address below and include the reference exactly.
          </AlertDescription>
        </Alert>
      )}

      {hasPartialPayment && (
        <div className="bg-muted/50 rounded-2xl p-4 text-sm">
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="text-foreground">Paid so far</span>
            <span className="font-semibold tabular-nums">
              {formatStroops(paidAmount)} / {formatStroops(request.amount_stroops)} {request.asset}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-background">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${Math.min(100, Math.max(0, paidRatio))}%` }}
            />
          </div>
        </div>
      )}

      <dl className="bg-muted/50 space-y-4 rounded-2xl p-4 text-sm">
        <CopyField label="Amount" value={formatStroops(request.amount_stroops)} />
        <CopyField label="Pay to" value={request.address} />
        <CopyField label="Reference (memo)" value={request.memo} />
      </dl>
      <p className="text-muted-foreground -mt-3 text-center text-xs">
        The reference must be included exactly, or the payment can&apos;t be matched to this charge.
      </p>

      <ShareLink amount={amount} />

      <p
        className="flex items-center justify-center gap-2 text-sm text-foreground"
        aria-live="polite"
      >
        <Clock className="size-4" aria-hidden />
        {remaining > 0 ? `Expires in ${formatCountdown(remaining)}` : 'Expiring…'}
      </p>

      {isOwner && (
        <div className="space-y-2">
          {cancelError && (
            <Alert variant="destructive">
              <AlertDescription>{cancelError}</AlertDescription>
            </Alert>
          )}
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={cancelling}
            onClick={() => void cancelRequest()}
          >
            {cancelling ? 'Cancelling…' : 'Cancel request'}
          </Button>
        </div>
      )}
    </main>
  )
}
