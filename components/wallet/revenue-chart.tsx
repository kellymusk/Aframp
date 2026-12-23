'use client'

import { useMemo, useState } from 'react'
import type { Payment } from '@/lib/api'
import { APP_LOCALE } from '@/lib/locale'
import { assetsInSeries, buildDailyRevenue } from '@/lib/revenue'

/** Bar chart of total confirmed payments per day for the last 7 days (#494). */
export function RevenueChart({ payments }: { payments: Payment[] }) {
  const entries = useMemo(() => buildDailyRevenue(payments), [payments])
  const assets = useMemo(() => assetsInSeries(entries), [entries])
  // Different currencies can't share one axis (25,000 cNGN would dwarf 15
  // USDC of similar value), so the chart shows one asset at a time.
  const weeklyTotals = useMemo(() => {
    const totals: Record<string, number> = {}
    for (const entry of entries) {
      for (const [asset, value] of Object.entries(entry.totals)) {
        totals[asset] = (totals[asset] ?? 0) + value
      }
    }
    return totals
  }, [entries])
  const [chosenAsset, setChosenAsset] = useState<string | null>(null)
  const selected =
    chosenAsset && assets.includes(chosenAsset)
      ? chosenAsset
      : [...assets].sort((a, b) => (weeklyTotals[b] ?? 0) - (weeklyTotals[a] ?? 0))[0]
  const selectedMax = selected
    ? Math.max(...entries.map((entry) => entry.totals[selected] ?? 0), 1)
    : 1

  return (
    <section className="bg-panel border-hairline relative overflow-hidden rounded-2xl border p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-dim text-xs">Last 7 days</p>
          <h2 className="text-lg font-bold tracking-tight text-white">Revenue</h2>
          {selected && (
            <p className="mt-1 text-sm text-white tabular-nums">
              {(weeklyTotals[selected] ?? 0).toLocaleString(APP_LOCALE, {
                maximumFractionDigits: 2,
              })}{' '}
              <span className="text-dim">{selected}</span>
            </p>
          )}
        </div>
        {assets.length > 1 && (
          <div role="group" aria-label="Currency" className="bg-raised flex rounded-full p-1">
            {assets.map((asset) => (
              <button
                key={asset}
                type="button"
                aria-pressed={asset === selected}
                onClick={() => setChosenAsset(asset)}
                className={
                  asset === selected
                    ? 'bg-nav-active rounded-full px-3 py-1 text-xs font-bold text-white'
                    : 'text-dim hover:text-bright rounded-full px-3 py-1 text-xs'
                }
              >
                {asset}
              </button>
            ))}
          </div>
        )}
      </div>

      {assets.length === 0 ? (
        <p className="text-dim mt-4 text-sm">No confirmed payments in the last 7 days.</p>
      ) : (
        <div className="mt-4 h-56" aria-hidden="true" inert tabIndex={-1}>
          <svg
            className="h-full w-full"
            viewBox="0 0 320 224"
            role="presentation"
            preserveAspectRatio="none"
          >
            {[24, 64, 104, 144, 184].map((y) => (
              <line
                key={y}
                x1="28"
                x2="312"
                y1={y}
                y2={y}
                stroke="var(--color-hairline)"
                strokeDasharray="3 3"
              />
            ))}
            {entries.map((entry, index) => {
              const value = selected ? (entry.totals[selected] ?? 0) : 0
              const height = value === 0 ? 0 : Math.max(4, (value / selectedMax) * 160)
              const x = 40 + index * 40
              const y = 184 - height
              return (
                <g key={entry.label}>
                  <rect
                    x={x}
                    y={y}
                    width="24"
                    height={height}
                    rx="4"
                    fill="var(--color-pos)"
                  />
                  <text
                    x={x + 12}
                    y="208"
                    textAnchor="middle"
                    fill="var(--color-dim)"
                    fontSize="10"
                  >
                    {entry.label}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>
      )}

      {/* Same data as the chart above, for screen readers and non-visual UAs. */}
      <table className="sr-only">
        <caption>Total confirmed payments per day for the last 7 days</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            {assets.map((asset) => (
              <th key={asset} scope="col">
                {asset}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.date}>
              <th scope="row">{entry.label}</th>
              {assets.map((asset) => (
                <td key={asset}>{(entry.totals[asset] ?? 0).toFixed(2)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
