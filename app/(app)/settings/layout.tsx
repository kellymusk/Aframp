import type { Metadata } from 'next'
import { SettingsNav } from './settings-nav'

export const metadata: Metadata = {
  title: 'Settings',
}

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-dim mt-1 text-sm">Manage your merchant account and integrations.</p>
      </header>

      <div className="flex flex-col gap-6 lg:flex-row">
        <aside className="shrink-0 lg:w-48">
          <SettingsNav />
        </aside>

        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  )
}