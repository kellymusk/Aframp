'use client'

import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { api, Payment } from '@/lib/api'
import { useSession } from '@/components/session-provider'
import { captureError, log } from '@/lib/observability'

export function usePaymentPoller(intervalMs = 30000) {
  const { session } = useSession()
  const seenIdsRef = useRef<Set<string>>(new Set())
  const initialFetchDone = useRef(false)
  const sessionTokenRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    const token = session?.token

    if (sessionTokenRef.current !== token) {
      sessionTokenRef.current = token
      seenIdsRef.current = new Set()
      initialFetchDone.current = false
    }

    if (!token) return

    let active = true

    const pollTransactions = async () => {
      try {
        const payments = await api.listTransactions(token, 20)
        if (!active) return

        const confirmedPayments = payments.filter((p: Payment) => p.status === 'confirmed')

        if (!initialFetchDone.current) {
          // On first load, seed the seen set so we don't spam historical toasts
          confirmedPayments.forEach((p: Payment) => seenIdsRef.current.add(p.id))
          initialFetchDone.current = true
          return
        }

        for (const payment of confirmedPayments) {
          if (!seenIdsRef.current.has(payment.id)) {
            seenIdsRef.current.add(payment.id)

            // Format amount (stroops to main unit conversion if needed, or raw representation)
            const formattedAmount = (Number(payment.amount_stroops) / 10000000).toLocaleString(
              undefined,
              {
                minimumFractionDigits: 2,
                maximumFractionDigits: 7,
              }
            )

            toast.success('New payment confirmed!', {
              description: `${formattedAmount} ${payment.asset}`,
              action: {
                label: 'View',
                onClick: () => {
                  window.location.href = '/transactions'
                },
              },
              duration: 6000,
            })
          }
        }
      } catch (err) {
        if (!active) return

        // Silently catch polling errors to avoid disrupting the dashboard experience
        if (err instanceof Error) {
          captureError(err, { context: 'use-payment-poller: transaction polling failed' })
        } else {
          log('warning', 'use-payment-poller: transaction polling failed', { error: String(err) })
        }
      }
    }

    // Only poll while the tab is visible. While hidden the interval is
    // stopped entirely; on return we poll once immediately and restart it.
    let timer: ReturnType<typeof setInterval> | undefined

    const stop = () => {
      clearInterval(timer)
      timer = undefined
    }

    const start = () => {
      stop()
      void pollTransactions()
      timer = setInterval(() => {
        if (!document.hidden) void pollTransactions()
      }, intervalMs)
    }

    const onVisibilityChange = () => {
      if (document.hidden) stop()
      else start()
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    // Poll immediately on mount/session change (unless the tab is hidden).
    if (!document.hidden) start()

    return () => {
      active = false
      stop()
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [session?.token, intervalMs])
}
