'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { useSession } from '@/components/session-provider'
import { isOffline } from '@/lib/api'
import { safeSessionStorage } from '@/lib/safe-storage'
import { CHALLENGE_SESSION_KEY } from '@/lib/otp-challenge'
import { TERMS_VERSION } from '@/lib/legal'
import { AuthHeader } from '@/components/brand/auth-header'
import { DEFAULT_PHONE_COUNTRY, getPhoneCountry, normalizePhone } from '@/lib/phone'
import { isCommonPassword } from '@/lib/password-strength'
import { SignupFields } from '@/components/auth/signup-fields'
import { ConsentCheckbox } from '@/components/auth/consent-checkbox'

const MIN_PASSWORD_LENGTH = 8

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function SignupPage() {
  const { session, ready, signUp } = useSession()
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [phone, setPhone] = useState('')
  const [countryCode, setCountryCode] = useState(DEFAULT_PHONE_COUNTRY.code)
  const country = getPhoneCountry(countryCode)
  const [error, setError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [offline, setOffline] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (ready && session) router.replace('/charge')
  }, [ready, session, router])

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setEmailError(null)
    setOffline(false)

    if (!name.trim() || !email.trim() || !password.trim() || !phone.trim()) {
      setError('Please fill in your business name, email, password, and phone number.')
      setSubmitting(false)
      return
    }

    if (!EMAIL_PATTERN.test(email.trim())) {
      setEmailError('Enter a valid email address.')
      setSubmitting(false)
      return
    }

    const normalizedPhone = normalizePhone(phone, country)
    if (!normalizedPhone.ok) {
      setError(normalizedPhone.message)
      setSubmitting(false)
      return
    }

    // Mirrors the server's own check so the error lands next to the field.
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters for your password.`)
      setSubmitting(false)
      return
    }

    if (isCommonPassword(password)) {
      setError('That password is too common. Choose something harder to guess.')
      setSubmitting(false)
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      setSubmitting(false)
      return
    }

    if (!acceptedTerms) {
      setError('Accept the terms of service and privacy policy to create your account.')
      setSubmitting(false)
      return
    }

    setSubmitting(true)
    try {
      const challenge = await signUp(
        email.trim(),
        password,
        name.trim(),
        normalizedPhone.e164,
        TERMS_VERSION
      )
      // #638: store challenge_id in sessionStorage instead of the URL
      safeSessionStorage.setItem(CHALLENGE_SESSION_KEY, challenge.challenge_id)
      router.push('/verify?flow=signup')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create your account')
      setOffline(isOffline(cause))
      setSubmitting(false)
    }
  }

  return (
    <main className="font-brand mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-8 px-6 py-12">
      <AuthHeader
        title="Create your account"
        subtitle="Takes a minute. You'll get a payment address straight after."
      />

      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        {error && (
          <Alert variant={offline ? 'notice' : 'destructive'}>
            {offline && <WifiOff className="size-4" aria-hidden />}
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <SignupFields
          name={name}
          onNameChange={setName}
          email={email}
          onEmailChange={(value) => {
            setEmail(value)
            if (emailError) setEmailError(null)
          }}
          emailError={emailError}
          phone={phone}
          onPhoneChange={setPhone}
          countryCode={countryCode}
          onCountryCodeChange={setCountryCode}
          country={country}
          password={password}
          onPasswordChange={setPassword}
          confirmPassword={confirmPassword}
          onConfirmPasswordChange={setConfirmPassword}
          minPasswordLength={MIN_PASSWORD_LENGTH}
        />

        <ConsentCheckbox checked={acceptedTerms} onCheckedChange={setAcceptedTerms} />

        <Button type="submit" size="lg" disabled={submitting} className="mt-2">
          {submitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>

      <p className="text-muted-foreground text-center text-sm">
        Already have an account?{' '}
        <Link href="/login" className="text-primary font-medium hover:underline">
          Sign in
        </Link>
      </p>
    </main>
  )
}