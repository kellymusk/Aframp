import { NextResponse } from 'next/server'
import { captureError } from '@/lib/observability'

export const revalidate = 86400

// Bundled fallback list so the bank list always loads even when Paystack is down.
const BANKS: { name: string; code: string }[] = [
  { name: 'Access Bank', code: '044' },
  { name: 'Citibank Nigeria', code: '023' },
  { name: 'Ecobank Nigeria', code: '050' },
  { name: 'Fidelity Bank', code: '070' },
  { name: 'First Bank of Nigeria', code: '011' },
  { name: 'First City Monument Bank', code: '214' },
  { name: 'Guaranty Trust Bank', code: '058' },
  { name: 'Heritage Bank', code: '030' },
  { name: 'Keystone Bank', code: '082' },
  { name: 'Kuda Bank', code: '50211' },
  { name: 'Polaris Bank', code: '076' },
  { name: 'Providus Bank', code: '101' },
  { name: 'Stanbic IBTC Bank', code: '221' },
  { name: 'Standard Chartered Bank', code: '068' },
  { name: 'Sterling Bank', code: '232' },
  { name: 'Union Bank of Nigeria', code: '032' },
  { name: 'United Bank for Africa', code: '033' },
  { name: 'Unity Bank', code: '215' },
  { name: 'Wema Bank', code: '035' },
  { name: 'Zenith Bank', code: '057' },
]

// Last-good response from Paystack, kept in memory for the lifetime of the server.
let lastGood: { name: string; code: string }[] | null = null

// #1431: the list rarely changes, so callers (CDN or browser) can reuse a
// response for an hour and serve a stale one for a day while revalidating,
// instead of every visit re-fetching Paystack.
const CACHE_CONTROL = 'public, s-maxage=3600, stale-while-revalidate=86400'

// #1431: Paystack has no documented SLA for this endpoint; without a
// timeout a slow upstream ties up this function indefinitely.
const UPSTREAM_TIMEOUT_MS = 5000

function fallbackResponse() {
  const banks = lastGood && lastGood.length > 0 ? lastGood : BANKS
  return NextResponse.json(
    {
      status: true,
      message: 'Banks retrieved',
      data: banks,
      source: lastGood ? 'cache' : 'fallback',
    },
    { status: 200, headers: { 'Cache-Control': CACHE_CONTROL } }
  )
}

export async function GET() {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    }

    if (process.env.PAYSTACK_SECRET_KEY) {
      headers['Authorization'] = `Bearer ${process.env.PAYSTACK_SECRET_KEY}`
    }

    const response = await fetch('https://api.paystack.co/bank?country=nigeria', {
      headers,
      next: { revalidate: 86400 },
      // A timeout rejects fetch() with a TimeoutError, which the catch
      // block below handles exactly like any other upstream failure: fall
      // back to the static list instead of leaving the request hanging.
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    })

    if (!response.ok) {
      captureError(new Error(`Paystack responded with ${response.status}`), {
        context: 'api/banks:paystack-non-ok',
        status: response.status,
      })
      return fallbackResponse()
    }

    const data = await response.json()

    // Never cache an empty list: it would replace the bundled fallback.
    if (Array.isArray(data?.data) && data.data.length > 0) {
      lastGood = data.data
    }

    return NextResponse.json(
      { ...data, source: 'paystack' },
      { headers: { 'Cache-Control': CACHE_CONTROL } }
    )
  } catch (error) {
    captureError(error, { context: 'api/banks:paystack-fetch-failed' })
    return fallbackResponse()
  }
}
