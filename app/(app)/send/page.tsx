'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { LoadingSpinner } from '@/components/ui/loading-spinner'
import { NativeSelect } from '@/components/ui/native-select'
import {
  api,
  ApiError,
  type Balance,
  type FeeEstimate,
  type Remittance,
  type SavedContact,
} from '@/lib/api'
import { formatStroops, isWholeKobo, parseAmountToStroops } from '@/lib/money'
import { useAuthenticatedSession } from '@/components/session-provider'
import { useContacts } from '@/lib/contacts'
import { Plus } from 'lucide-react'
import { AddressField } from '@/components/send/address-field'
import { AmountField } from '@/components/send/amount-field'
import { SendConfirmation } from '@/components/send/send-confirmation'
import { RecentSends } from '@/components/send/recent-sends'

const ASSETS = ['XLM', 'cNGN']
const STELLAR_ADDRESS_LENGTH = 56

// Note: the address field, amount entry, confirmation summary and recent sends
// list live in components/send/ so this page stays a thin composition.

interface SendState {
  address: string
  amount: string
  asset: string
  memo: string
  error: string | null
  feeEstimate: FeeEstimate | null
  loadingFee: boolean
  feeError: boolean
  submitting: boolean
  remittances: Remittance[]
  showContacts: boolean
}

export default function SendPage() {
  const { token } = useAuthenticatedSession()
  const searchParams = useSearchParams()
  const [balances, setBalances] = useState<Balance[] | null>(null)
  const [state, setState] = useState<SendState>({
    address: searchParams.get('to') ?? '',
    amount: '',
    asset: 'XLM',
    memo: '',
    error: null,
    feeEstimate: null,
    loadingFee: false,
    feeError: false,
    submitting: false,
    remittances: [],
    showContacts: false,
  })
  const [contacts, setContacts] = useState<SavedContact[]>([])

  useEffect(() => {
    const controller = new AbortController()
    api
      .listSavedContacts(token, controller.signal)
      .then((nextContacts) => {
        if (controller.signal.aborted) return
        setContacts(nextContacts)
      })
      .catch((cause) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        if (controller.signal.aborted) return
        // A failed contact lookup must never block sending: fall back to an
        // empty picker and let the user type the address manually.
        setContacts([])
      })
    return () => controller.abort()
  }, [token])

  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const [nextBalances, nextRemittances] = await Promise.all([
          api.getBalances(token, signal),
          api.listRemittances(token, 20, signal),
        ])
        setBalances(nextBalances)
        setState((prev) => ({ ...prev, remittances: nextRemittances }))
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        if (cause instanceof ApiError && cause.status === 0) throw cause
        setState((prev) => ({
          ...prev,
          error: cause instanceof Error ? cause.message : 'Could not load your send details',
        }))
        setBalances([])
      }
    },
    [token]
  )

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  // Load fee estimate when amount or asset changes
  useEffect(() => {
    const stroops = parseAmountToStroops(state.amount)
    if (stroops === null || stroops <= 0n) {
      setState((prev) => ({ ...prev, feeEstimate: null, feeError: false }))
      return
    }

    const loadFee = async () => {
      setState((prev) => ({ ...prev, loadingFee: true, feeError: false }))
      try {
        const estimate = await api.getRemittanceFeeEstimate(token, stroops, state.asset)
        setState((prev) => ({ ...prev, feeEstimate: estimate, loadingFee: false }))
      } catch {
        // A failed estimate must never block the send: fall back to the plain
        // amount and let the user know the fee could not be fetched (#708).
        setState((prev) => ({ ...prev, feeEstimate: null, loadingFee: false, feeError: true }))
      }
    }

    const timer = setTimeout(loadFee, 500)
    return () => clearTimeout(timer)
  }, [state.amount, state.asset, token])

  const available = balances?.find((balance) => balance.asset === state.asset)?.available ?? 0n
  const stroops = parseAmountToStroops(state.amount)

  function validateAddress(): boolean {
    if (state.address.length !== STELLAR_ADDRESS_LENGTH) return false
    if (!state.address.startsWith('G')) return false
    return /^[A-Z0-9]{56}$/.test(state.address)
  }

  function validate(): string | null {
    if (!state.address) return 'Enter recipient address.'
    if (!validateAddress())
      return 'Recipient address must be a valid 56-character Stellar address starting with G.'
    if (stroops === null || stroops <= 0n) return 'Enter an amount to send.'
    if (!isWholeKobo(stroops)) return 'Amount must be a whole number of stroops.'
    if (stroops > available) return 'That is more than your available balance.'
    return null
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const problem = validate()
    if (problem) {
      setState((prev) => ({ ...prev, error: problem }))
      return
    }

    setState((prev) => ({ ...prev, submitting: true, error: null }))
    try {
      await api.createRemittance(
        token,
        state.address,
        stroops!,
        state.asset,
        state.memo || undefined
      )
      setState((prev) => ({
        ...prev,
        address: '',
        amount: '',
        memo: '',
        feeEstimate: null,
        feeError: false,
        error: null,
      }))
      await load()
    } catch (cause) {
      setState((prev) => ({
        ...prev,
        error: cause instanceof Error ? cause.message : 'Send failed',
      }))
    } finally {
      setState((prev) => ({ ...prev, submitting: false }))
    }
  }

  if (!balances) {
    return (
      <div className="flex justify-center py-16">
        <LoadingSpinner />
      </div>
    )
  }

  const totalAmount = state.feeEstimate ? state.feeEstimate.total_stroops : stroops

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Send money</h1>
          <p className="text-dim mt-1 text-sm">
            {formatStroops(available)} {state.asset} available
          </p>
        </div>
        <Link href="/contacts">
          <Button variant="secondary" size="sm" className="gap-2">
            <Plus className="size-4" />
            Contacts
          </Button>
        </Link>
      </header>

      <div className="mt-6 max-w-xl space-y-5">
        <form
          onSubmit={submit}
          className="bg-panel border-hairline flex flex-col gap-4 rounded-2xl border p-5"
        >
          {state.error && (
            <Alert variant="destructive">
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="asset">Asset</Label>
            <NativeSelect
              id="asset"
              value={state.asset}
              onValueChange={(asset) => setState((prev) => ({ ...prev, asset }))}
            >
              {ASSETS.map((asset) => (
                <option key={asset} value={asset}>
                  {asset}
                </option>
              ))}
            </NativeSelect>
          </div>

          <AddressField
            value={state.address}
            showContacts={state.showContacts}
            contacts={contacts}
            invalid={Boolean(state.address) && !validateAddress()}
            onChange={(address) =>
              setState((prev) => ({
                ...prev,
                address: address.toUpperCase(),
                showContacts: address.length > 0 ? false : contacts.length > 0,
              }))
            }
            onFocus={() =>
              setState((prev) => ({
                ...prev,
                showContacts: prev.address.length === 0 && contacts.length > 0,
              }))
            }
            onSelectContact={(address) =>
              setState((prev) => ({ ...prev, address, showContacts: false }))
            }
          />

          <AmountField
            asset={state.asset}
            amount={state.amount}
            memo={state.memo}
            onAmountChange={(amount) => setState((prev) => ({ ...prev, amount }))}
            onMemoChange={(memo) => setState((prev) => ({ ...prev, memo }))}
          />

          <SendConfirmation
            asset={state.asset}
            stroops={stroops}
            feeEstimate={state.feeEstimate}
            totalAmount={totalAmount}
            loadingFee={state.loadingFee}
            feeError={state.feeError}
          />

          <Button
            type="submit"
            size="lg"
            disabled={state.submitting || !validateAddress() || !stroops || stroops <= 0n}
          >
            {state.submitting ? 'Sending…' : 'Send money'}
          </Button>
        </form>

        <RecentSends remittances={state.remittances} />
      </div>
    </div>
  )
}
