'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { BrandLoader } from '@/components/feedback/brand-loader'
import { ErrorState } from '@/components/feedback/states'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'
import { homeRouteForRole } from '@/lib/rbac'

// Same storage contract as the OTP flow in src/components/auth/auth-card.tsx.
const AUTH_STORAGE_KEY = 'cis_cwie_auth'
const TOKEN_STORAGE_KEY = 'cis_cwie_token'

/** Maps backend error codes onto the translation keys under login.sso.errors. */
const ERROR_KEYS: Record<string, string> = {
  no_account: 'noAccount',
  access_denied: 'accessDenied',
  sso_not_configured: 'notConfigured',
  not_configured: 'notConfigured',
  sso_disabled: 'notConfigured',
  sso_unavailable: 'unavailable',
  unavailable: 'unavailable',
  invalid_state: 'invalidState',
  invalid_response: 'invalidResponse',
  unknown: 'unknown',
}

/**
 * Landing page for the ICIT SSO redirect.
 *
 * The backend hands the signed app JWT over in the URL fragment, which the
 * browser never forwards to a server. It is stored exactly where the OTP flow
 * stores it, then the user is routed to the area their role may open.
 */
export default function SsoCallbackPage() {
  const { language } = useLanguage()
  const t = getTranslation(language)
  const [errorCode, setErrorCode] = useState<string | null>(null)

  useEffect(() => {
    const completeSignIn = () => {
      const hash = window.location.hash.startsWith('#')
        ? window.location.hash.slice(1)
        : window.location.hash

      if (!hash) {
        setErrorCode('invalid_response')
        return
      }

      const params = new URLSearchParams(hash)
      const error = params.get('error')

      if (error) {
        setErrorCode(error)
        return
      }

      const accessToken = params.get('access_token')
      const role = params.get('role')
      const email = params.get('email')
      const profileId = params.get('profile_id')

      if (!accessToken || !role || !email) {
        setErrorCode('invalid_response')
        return
      }

      try {
        localStorage.setItem(
          AUTH_STORAGE_KEY,
          JSON.stringify({ email, role, profile_id: profileId })
        )
        localStorage.setItem(TOKEN_STORAGE_KEY, accessToken)
      } catch {
        setErrorCode('unknown')
        return
      }

      // Remove the token from the address bar and history before navigating.
      window.history.replaceState(null, '', window.location.pathname)
      window.location.replace(homeRouteForRole(role))
    }

    completeSignIn()

    // A hash-only navigation does not remount this page, so handle it
    // explicitly instead of silently doing nothing.
    window.addEventListener('hashchange', completeSignIn)
    return () => window.removeEventListener('hashchange', completeSignIn)
  }, [])

  const ssoErrors = t.login.sso.errors as Record<string, string>
  const errorMessage = errorCode
    ? ssoErrors[ERROR_KEYS[errorCode] ?? 'unknown'] ?? ssoErrors.unknown
    : null

  if (!errorMessage) {
    return <BrandLoader step={t.login.sso.completing} />
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-10">
      <ErrorState
        className="w-full max-w-md"
        title={t.login.sso.failedTitle}
        body={errorMessage}
        action={
          <Link href="/login" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:opacity-90">
            <ArrowLeft className="size-4" aria-hidden />
            {t.login.sso.backToLogin}
          </Link>
        }
      />
    </main>
  )
}
