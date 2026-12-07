'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertCircle, ArrowLeft, ShieldCheck } from 'lucide-react'
import { LoadingIndicator } from '@/components/loading-state'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'
import { homeRouteForRole } from '@/lib/rbac'

// Same storage contract as the OTP flow in src/components/login-card.tsx.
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

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-5 py-10">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-7 shadow-lg md:p-9">
        {errorMessage ? (
          <>
            <div className="flex size-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
              <AlertCircle className="size-5" />
            </div>
            <h1 className="mt-5 font-display text-2xl font-bold">
              {t.login.sso.failedTitle}
            </h1>
            <div role="alert" aria-live="assertive" className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {errorMessage}
            </div>
            <Link
              href="/login"
              className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
            >
              <ArrowLeft className="size-4" />
              {t.login.sso.backToLogin}
            </Link>
          </>
        ) : (
          <>
            <div className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <ShieldCheck className="size-5" />
            </div>
            <div role="status" aria-live="polite" aria-busy="true" className="mt-5">
              <h1 className="flex items-center gap-2 font-display text-2xl font-bold">
                <LoadingIndicator size="md" tone="primary" />
                {t.login.sso.completing}
              </h1>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {t.login.sso.wait}
            </p>
          </>
        )}
      </div>
    </main>
  )
}
