'use client'

import { useRouter } from 'next/navigation'
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Banknote,
  Home,
  LogOut,
  Receipt,
  Settings,
  ShieldCheck,
  Users,
  Wallet as WalletIcon,
} from 'lucide-react'

import { useTranslations } from 'next-intl'

import { NavShell, type NavLink } from '@/components/nav/nav-shell'
import { useSession } from '@/components/session-provider'
import { useStellarStatus } from '@/hooks/use-stellar-status'
import { cn } from '@/lib/utils'

export function WalletSidebar() {
  const t = useTranslations('nav')
  const tCommon = useTranslations('common')
  const { me, signOut } = useSession()
  const router = useRouter()

  const links: NavLink[] = [
    { label: t('home'), icon: Home, href: '/home' },
    { label: t('charge'), icon: Banknote, href: '/charge' },
    { label: t('sendMoney'), icon: ArrowUpToLine, href: '/send' },
    { label: t('contacts'), icon: Users, href: '/contacts' },
    { label: t('payments'), icon: Receipt, href: '/transactions' },
    { label: t('cashOut'), icon: ArrowDownToLine, href: '/withdraw' },
    { label: t('wallet'), icon: WalletIcon, href: '/wallet' },
    { label: t('settings'), icon: Settings, href: '/settings' },
  ]
  const { status: stellarStatus, description: stellarDescription } = useStellarStatus()

  const statusColor =
    stellarStatus === 'operational'
      ? 'bg-green-500'
      : stellarStatus === 'degraded'
        ? 'bg-amber-500'
        : stellarStatus === 'outage'
          ? 'bg-red-500'
          : 'bg-gray-500'

  const navLinks = me?.is_admin
    ? [...links, { label: t('admin'), icon: ShieldCheck, href: '/admin' }]
    : links

  return (
    <NavShell
      subtitle={t('merchantSubtitle')}
      links={navLinks}
      badge={
        <div
          role="img"
          className={cn('size-2.5 rounded-full', statusColor)}
          title={`Stellar Network: ${stellarDescription}`}
          aria-label={`Stellar Network status: ${stellarDescription}`}
        />
      }
      footer={
        <>
          <button
            type="button"
            onClick={() => {
              signOut()
              router.replace('/login')
            }}
            className="text-dim hover:bg-raised hover:text-bright flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors"
          >
            <LogOut className="size-4 shrink-0" strokeWidth={1.75} />
            {tCommon('signOut')}
          </button>
          <p className="text-dim px-1 text-xs">{tCommon('secureTagline')}</p>
        </>
      }
    />
  )
}
