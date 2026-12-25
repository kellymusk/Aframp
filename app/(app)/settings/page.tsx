'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Separator } from '@/components/ui/separator'
import { LoadingSpinner } from '@/components/ui/loading-spinner'
import { ActiveSessions } from '@/components/active-sessions'
import { api, type Me } from '@/lib/api'
import { useAuthenticatedSession, useSession } from '@/components/session-provider'
import { ProfileDetailsSection } from '@/components/settings/profile-details-section'
import { EmailAddressSection } from '@/components/settings/email-address-section'
import { PhoneNumberSection } from '@/components/settings/phone-number-section'
import { NotificationsSection } from '@/components/settings/notifications-section'
import { AccountDeletionSection } from '@/components/settings/account-deletion-section'

function getInitials(name: string | null): string {
  if (!name) return '?'
  return name
    .split(' ')
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

export default function ProfilePage() {
  const { token } = useAuthenticatedSession()
  const { signOut, refreshMe, me: cachedMe, meLoading, meError } = useSession()
  const router = useRouter()

  const [me, setMe] = useState<Me | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  // The profile is loaded once by the session provider; seed the editable form from it.
  useEffect(() => {
    if (cachedMe && !me) {
      setMe(cachedMe)
    }
  }, [cachedMe, me])

  function showSuccess(message: string) {
    setSuccess(message)
    setTimeout(() => setSuccess(null), 4000)
  }

  async function deleteAccount() {
    setError(null)
    try {
      await api.deleteAccount(token)
      signOut()
      router.replace('/login')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete account')
      throw cause
    }
  }

  if (!me && (meLoading || cachedMe)) {
    return (
      <div className="flex justify-center py-16">
        <LoadingSpinner />
      </div>
    )
  }

  const loadError = meError
    ? meError instanceof Error
      ? meError.message
      : 'Could not load profile'
    : null
  const shownError = error ?? loadError
  const displayName = me?.merchant_name ?? me?.name ?? 'Merchant'
  const displayEmail = me?.email ?? ''
  const displayPhone = me?.phone_number || 'Not set'

  return (
    <div className="space-y-8">
      {/* Header with avatar */}
      <div className="flex items-center gap-4">
        <Avatar size="lg" className="bg-primary text-primary-foreground">
          <AvatarFallback className="text-lg font-bold">{getInitials(displayName)}</AvatarFallback>
        </Avatar>
        <div>
          <h2 className="text-lg font-bold tracking-tight text-white">{displayName}</h2>
          <p className="text-dim text-sm">{displayEmail}</p>
        </div>
      </div>

      {success && (
        <Alert className="border-emerald-500/30 bg-emerald-500/10">
          <AlertDescription className="text-emerald-200">{success}</AlertDescription>
        </Alert>
      )}

      {shownError && (
        <Alert variant="destructive">
          <AlertDescription>{shownError}</AlertDescription>
        </Alert>
      )}

      <ProfileDetailsSection
        token={token}
        initialName={me?.name ?? ''}
        initialMerchantName={me?.merchant_name ?? ''}
        onUpdated={(updated) => setMe((prev) => (prev ? { ...prev, ...updated } : prev))}
        refreshMe={refreshMe}
        onSuccess={showSuccess}
        onError={setError}
      />

      <EmailAddressSection
        token={token}
        currentEmail={me?.email ?? ''}
        onSuccess={showSuccess}
        onError={setError}
      />

      <PhoneNumberSection
        token={token}
        displayPhone={displayPhone}
        refreshMe={refreshMe}
        onSuccess={showSuccess}
      />

      <NotificationsSection />

      <ActiveSessions />

      <Separator />

      <AccountDeletionSection
        displayEmail={displayEmail}
        onDelete={deleteAccount}
        onError={setError}
      />
    </div>
  )
}
