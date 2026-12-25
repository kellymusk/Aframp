'use client'

import { use, useState, useRef, useCallback } from 'react'
import Link from 'next/link'
import { Ban, Check, Clock } from 'lucide-react'
import { AframpMark } from '@/components/brand/aframp-mark'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/loading-spinner'
import { ErrorState } from '@/components/ui/error-state'
import { formatStroops } from '@/lib/money'
import { downloadBlob } from '@/lib/download'
import { useOptionalSession } from '@/components/session-provider'
import { usePaymentRequestPolling } from '@/components/request/use-payment-request-polling'
import { useCountdown } from '@/components/request/use-countdown'
import { PaymentDetails } from '@/components/request/payment-details'
import { ShareLink } from '@/components/request/share-link'
import { CancelRequestButton } from '@/components/request/cancel-request-button'
import { CountdownLabel } from '@/components/request/countdown-label'

export default function PaymentRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const session = useOptionalSession()?.session ?? null
  const { request, error, reload, setRequest } = usePaymentRequestPolling(id)
  const remaining = useCountdown(request)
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

  if (error && !request) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-6">
        <ErrorState
          message={
            error === 'backend-down'
              ? "We can't connect to the payment server right now. Please try again in a moment."
              : error
          }
          onRetry={() => void reload()}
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

      <PaymentDetails request={request} amount={amount} error={error} />

      <ShareLink amount={amount} />

      <CountdownLabel remaining={remaining} />

      {isOwner && (
        <CancelRequestButton
          requestId={id}
          token={session.token}
          onCancelled={setRequest}
          onError={setCancelError}
          error={cancelError}
        />
      )}
    </main>
  )
}
