export type FiatCurrency = 'NGN' | 'KES' | 'GHS' | 'ZAR' | 'UGX'

/**
 * Assets accepted on **both** rails — onramp (fiat → crypto) and offramp
 * (crypto → fiat). Both rail unions are composed from this base so the two
 * can't drift apart silently: adding an asset to either rail forces a
 * decision about the other, and `types/__tests__/assets.test.ts` asserts the
 * documented overlap (cNGN, USDC, XLM) still holds (#1178).
 */
export type CrossRailAsset = 'cNGN' | 'USDC' | 'XLM'

/**
 * Crypto assets the onramp can mint for fiat.
 *
 * Per-rail support intentionally differs (#1178):
 * - shared with the offramp: cNGN, USDC, XLM (see `CrossRailAsset`);
 * - onramp-only: cKES and cGHS — fiat-backed wrappers that are minted on
 *   deposit but have no cash-out rail yet, so they can never be cashed out.
 */
export type CryptoAsset = CrossRailAsset | 'cKES' | 'cGHS'

/**
 * One row in a rendered transaction list. Unlike the order records, amounts
 * here are **preformatted display strings** (e.g. '₦1,000.00' / '25 USDC')
 * derived from the numeric order fields — `fromAmount` from `OnrampOrder.amount`,
 * `toAmount` from `OnrampOrder.cryptoAmount` (#1179). Keep them display-only:
 * never parse them back for arithmetic or rates.
 */
export interface TransactionItem {
  id: string
  /** Formatted fiat amount sent (from `OnrampOrder.amount`). */
  fromAmount: string
  /** Formatted crypto amount received (from `OnrampOrder.cryptoAmount`). */
  toAmount: string
  /**
   * Lowercase snake_case to match `OrderStatus` conventions (#1179); map to
   * display copy at render time. 'pending' has no `OrderStatus` counterpart —
   * an in-flight order sits at 'awaiting_payment', but a rendered row only
   * distinguishes completed / pending / failed.
   */
  status: 'completed' | 'pending' | 'failed'
  timeLabel: string
}
