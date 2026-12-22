import { request, withIdempotencyKey, type UUID } from './shared'

export interface Wallet {
  id: UUID
  merchant_id: UUID
  address: string
  network: string
  created_at: string
}

export interface Balance {
  merchant_id: UUID
  asset: string
  available: bigint
  pending: bigint
  updated_at: string
}

export type PaymentStatus = 'detected' | 'verified' | 'confirmed' | 'failed'

export interface Payment {
  id: UUID
  merchant_id: UUID
  wallet_id: UUID
  wallet_address: string
  tx_hash: string
  amount_stroops: bigint
  asset: string
  network: string
  status: PaymentStatus
  confirmations: number
  created_at: string
  updated_at: string
}

export type PaymentRequestStatus = 'pending' | 'paid' | 'expired' | 'cancelled'

export interface PaymentRequest {
  id: UUID
  merchant_id: UUID
  address: string
  network: string
  amount_stroops: bigint
  amount_paid_stroops?: bigint
  asset: string
  memo: string
  /** Business name shown to the customer on the public payment page. */
  merchant_name?: string | null
  status: PaymentRequestStatus
  allow_partial?: boolean
  expires_at: string
  created_at: string
  /** null for any asset with no configured issuer — currently everything but XLM. */
  sep7_uri: string | null
}

export type RefundStatus = 'pending' | 'completed' | 'failed'

export interface Refund {
  id: UUID
  payment_id: UUID
  merchant_id: UUID
  amount_stroops: bigint
  asset: string
  status: RefundStatus
  recipient: string | null
  created_at: string
  updated_at: string
}

export type WithdrawalStatus = 'pending' | 'processing' | 'completed' | 'failed'

export interface Withdrawal {
  id: UUID
  merchant_id: UUID
  amount_stroops: bigint
  asset: string
  status: WithdrawalStatus
  provider: string | null
  provider_reference: string | null
  bank_code: string | null
  account_number: string | null
  failure_reason: string | null
  created_at: string
  updated_at: string
}

/** What an API key may do: read data, take charges, or cash out. */
export type ApiKeyScope = 'read' | 'charges' | 'payouts'

export interface ApiKey {
  id: UUID
  merchant_id: UUID
  name: string
  key_preview: string // e.g. "ak_live_••••••••••••••••"
  /** Empty or missing on keys created before scopes existed — those have full access. */
  scopes?: ApiKeyScope[]
  /** null when the key never expires. */
  expires_at?: string | null
  created_at: string
  last_used_at: string | null
  revoked_at: string | null
}

export interface CreateApiKeyOptions {
  /** At least one scope is required; never let the backend default to full access. */
  scopes: ApiKeyScope[]
  /** ISO timestamp; omit or null for a key that never expires. */
  expiresAt?: string | null
}

export function createWallet(token: string, signal?: AbortSignal): Promise<Wallet> {
  return request<Wallet>('/wallet/create', { method: 'POST', body: {}, token, signal })
}

export function getWallet(token: string, signal?: AbortSignal): Promise<Wallet> {
  return request<Wallet>('/wallet', { token, signal })
}

export function getBalances(token: string, signal?: AbortSignal): Promise<Balance[]> {
  return request<Balance[]>('/balance', { token, signal })
}

export function listTransactions(
  token: string,
  limit = 50,
  signal?: AbortSignal
): Promise<Payment[]> {
  return request<Payment[]>(`/transactions?limit=${limit}`, { token, signal })
}

export function createPaymentRequest(
  token: string,
  amountStroops: bigint,
  asset?: string,
  expiresInSecs?: number,
  allowPartial = false
): Promise<PaymentRequest> {
  const body = {
    amount_stroops: amountStroops,
    ...(asset ? { asset } : {}),
    ...(expiresInSecs ? { expires_in_secs: expiresInSecs } : {}),
    ...(allowPartial ? { allow_partial: true } : {}),
  }
  return withIdempotencyKey('/payment-requests', token, body, (idempotencyKey) =>
    request<PaymentRequest>('/payment-requests', { method: 'POST', token, body, idempotencyKey })
  )
}

export function listPaymentRequests(
  token: string,
  limit = 50,
  signal?: AbortSignal
): Promise<PaymentRequest[]> {
  return request<PaymentRequest[]>(`/payment-requests?limit=${limit}`, { token, signal })
}

/** Owner only, and only while the request is still pending. */
export function cancelPaymentRequest(token: string, id: string): Promise<PaymentRequest> {
  return request<PaymentRequest>(`/payment-requests/${id}/cancel`, { method: 'POST', token })
}

const PAYMENT_REQUEST_STATUSES: ReadonlySet<string> = new Set<PaymentRequestStatus>([
  'pending',
  'paid',
  'expired',
  'cancelled',
])

// #1433: hand-written guard for the payment-request response shape — this
// endpoint is public (no account, no auth to fall back on), so a shape
// mismatch should surface as a clear error rather than a customer staring
// at a page that silently rendered "undefined".
function isPaymentRequest(value: unknown): value is PaymentRequest {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return (
    typeof v.id === 'string' &&
    typeof v.merchant_id === 'string' &&
    typeof v.address === 'string' &&
    typeof v.network === 'string' &&
    typeof v.amount_stroops === 'bigint' &&
    typeof v.asset === 'string' &&
    typeof v.memo === 'string' &&
    typeof v.status === 'string' &&
    PAYMENT_REQUEST_STATUSES.has(v.status) &&
    typeof v.expires_at === 'string' &&
    typeof v.created_at === 'string' &&
    (v.sep7_uri === null || typeof v.sep7_uri === 'string')
  )
}

/** Deliberately public — a customer's wallet reads this without an account. */
export function getPaymentRequest(id: string, signal?: AbortSignal): Promise<PaymentRequest> {
  return request<PaymentRequest>(`/payment-requests/${id}`, {
    signal,
    validate: (value) => {
      if (!isPaymentRequest(value)) throw new Error('Unexpected response shape for payment request')
    },
  })
}

export function createRefund(
  token: string,
  paymentId: string,
  amountStroops: bigint,
  recipientAddress: string,
  reason?: string
): Promise<Refund> {
  const path = `/payments/${paymentId}/refund`
  const body = {
    amount_stroops: amountStroops,
    recipient: recipientAddress,
    ...(reason ? { reason } : {}),
  }
  return withIdempotencyKey(path, token, body, (idempotencyKey) =>
    request<Refund>(path, { method: 'POST', token, body, idempotencyKey })
  )
}

export function listRefunds(token: string, limit = 50, signal?: AbortSignal): Promise<Refund[]> {
  return request<Refund[]>(`/refunds?limit=${limit}`, { token, signal })
}

export function createWithdrawal(
  token: string,
  amountStroops: bigint,
  bankCode: string,
  accountNumber: string,
  asset = 'cNGN'
): Promise<Withdrawal> {
  const body = {
    amount_stroops: amountStroops,
    asset,
    bank_code: bankCode,
    account_number: accountNumber,
  }
  return withIdempotencyKey('/withdraw', token, body, (idempotencyKey) =>
    request<Withdrawal>('/withdraw', { method: 'POST', token, body, idempotencyKey })
  )
}

export function listWithdrawals(
  token: string,
  limit = 50,
  signal?: AbortSignal
): Promise<Withdrawal[]> {
  return request<Withdrawal[]>(`/withdrawals?limit=${limit}`, { token, signal })
}

export function listApiKeys(token: string, signal?: AbortSignal): Promise<ApiKey[]> {
  return request<ApiKey[]>('/api-keys', { token, signal })
}

export function createApiKey(
  token: string,
  name: string,
  options: CreateApiKeyOptions
): Promise<{ api_key: ApiKey; full_key: string }> {
  const { scopes, expiresAt } = options ?? {}
  if (!Array.isArray(scopes) || scopes.length === 0) {
    throw new Error('createApiKey requires at least one scope')
  }
  return request<{ api_key: ApiKey; full_key: string }>('/api-keys', {
    method: 'POST',
    token,
    body: {
      name,
      scopes,
      ...(expiresAt ? { expires_at: expiresAt } : {}),
    },
  })
}

export function revokeApiKey(token: string, id: UUID): Promise<void> {
  return request<void>(`/api-keys/${id}`, { method: 'DELETE', token })
}

export function createOzowPayment(
  token: string,
  amountZAR: number,
  bankCode: string,
  returnUrl: string
): Promise<{ payment_url: string; transaction_id: string }> {
  return request<{ payment_url: string; transaction_id: string }>('/onramp/ozow/initiate', {
    method: 'POST',
    token,
    body: {
      amount: amountZAR,
      bank_code: bankCode,
      return_url: returnUrl,
    },
  })
}

export function verifyOzowPayment(
  token: string,
  transactionId: string
): Promise<{ status: 'pending' | 'completed' | 'failed'; tx_hash?: string }> {
  return request<{ status: 'pending' | 'completed' | 'failed'; tx_hash?: string }>(
    `/onramp/ozow/verify/${transactionId}`,
    { token }
  )
}

export const paymentsApi = {
  createWallet,
  getWallet,
  getBalances,
  listTransactions,
  createPaymentRequest,
  cancelPaymentRequest,
  listPaymentRequests,
  getPaymentRequest,
  createRefund,
  listRefunds,
  createWithdrawal,
  listWithdrawals,
  listApiKeys,
  createApiKey,
  revokeApiKey,
  createOzowPayment,
  verifyOzowPayment,
}
