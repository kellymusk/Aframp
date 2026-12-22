'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowDownToLine,
  LayoutDashboard,
  ArrowLeft,
  LogOut,
  Receipt,
  Store,
  Users,
  Wallet as WalletIcon,
} from 'lucide-react'

import { useTranslations } from 'next-intl'

import { NavShell, type NavLink } from '@/components/nav/nav-shell'
import { useSession } from '@/components/session-provider'

export function AdminSidebar() {
  const t = useTranslations('nav')
  const tCommon = useTranslations('common')
  const { signOut } = useSession()
  const router = useRouter()

  const links: NavLink[] = [
    { label: t('overview'), icon: LayoutDashboard, href: '/admin', exact: true },
    { label: t('merchants'), icon: Store, href: '/admin/merchants' },
    { label: t('users'), icon: Users, href: '/admin/users' },
    { label: t('wallets'), icon: WalletIcon, href: '/admin/wallets' },
    { label: t('transactions'), icon: Receipt, href: '/admin/transactions' },
    { label: t('withdrawals'), icon: ArrowDownToLine, href: '/admin/withdrawals' },
    { label: t('paymentRequests'), icon: Receipt, href: '/admin/payment-requests' },
  ]

  return (
    <NavShell
      subtitle={t('adminSubtitle')}
      links={links}
      footer={
        <>
          <Link
            href="/home"
            className="text-dim hover:bg-raised hover:text-bright flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors"
          >
            <ArrowLeft className="size-4 shrink-0" strokeWidth={1.75} />
            {t('backToMerchant')}
          </Link>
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
        </>
      }
    />
  )
}
