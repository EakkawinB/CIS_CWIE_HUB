'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { BrandLoader } from '@/components/feedback/brand-loader'
import { ErrorState } from '@/components/feedback/states'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'
import { AFTER_LOGIN_KEY } from '@/components/auth/auth-card'
import { safeRedirect } from '@/lib/rbac'
import { markSignedIn } from '@/components/feedback/page-loading'

/** Maps backend error codes onto the translation keys under login.sso.errors. */
const ERROR_KEYS: Record<string, string> = {
  no_account: 'noAccount',
  registration_pending: 'registrationPending',
  registration_required: 'registrationRequired',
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
 * The backend has already set the session cookies on the redirect that brought
 * the browser here. The URL fragment still carries the role (and, until the
 * body token is retired, a token that is deliberately ignored); it is removed
 * from the address bar and the user is routed to the area their role may open.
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

      const role = params.get('role')

      if (!role) {
        setErrorCode('invalid_response')
        return
      }

      // Remove the fragment from the address bar and history before navigating.
      window.history.replaceState(null, '', window.location.pathname)
      const wanted = sessionStorage.getItem(AFTER_LOGIN_KEY)
      sessionStorage.removeItem(AFTER_LOGIN_KEY)
      markSignedIn()
      window.location.replace(safeRedirect(wanted, role))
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
