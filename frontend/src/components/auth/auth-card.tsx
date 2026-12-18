'use client'

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { motion } from 'motion/react'
import { BlockingPopup } from '@/components/feedback/blocking-popup'
import { toast } from '@/components/ui/toast'
import { ssoApi, type MyRegistration } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { translateError } from '@/lib/auth-errors'
import { authCopy } from '@/lib/copy/auth'
import { useLanguage } from '@/lib/language-context'
import { fetchOtpPolicy } from '@/lib/public-api'
import { safeRedirect } from '@/lib/rbac'
import { cn } from '@/lib/utils'
import { DevLoginPanel } from './dev-login-panel'
import { EmailCodeForm } from './email-code-form'
import { OtpDialog, type RequestsLeft, type VerifiedLogin } from './otp-dialog'
import { RegistrationPanel, RegistrationSent } from './registration-panel'

type Mode = 'login' | 'register'

// /login?mode=register opens the register side; the server cannot see the query.
const subscribeToUrl = (onChange: () => void) => {
  window.addEventListener('popstate', onChange)
  return () => window.removeEventListener('popstate', onChange)
}
const modeInUrl = (): Mode => (new URLSearchParams(window.location.search).get('mode') === 'register' ? 'register' : 'login')
const serverMode = (): Mode => 'login'

/** `?redirect=` : where to go after signing in (untrusted, checked by safeRedirect). */
const redirectInUrl = () => new URLSearchParams(window.location.search).get('redirect')
const serverRedirect = () => null

/** The SSO round trip leaves this page, so the wanted page waits in sessionStorage. */
export const AFTER_LOGIN_KEY = 'cwie_after_login'

/** Keeps the card's height easing between the two forms. */
function useHeight() {
  const [height, setHeight] = useState<number>()
  const measure = useCallback((node: HTMLDivElement | null) => {
    if (!node) return
    const observer = new ResizeObserver(() => setHeight(node.offsetHeight))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [height, measure] as const
}

export function AuthCard() {
  const { language } = useLanguage()
  const t = authCopy[language]
  const { user, refresh, clearExpired } = useAuth()
  // The request just sent: its result stays on the card after the server ends the session.
  const [sent, setSent] = useState<MyRegistration | null>(null)
  const fromUrl = useSyncExternalStore(subscribeToUrl, modeInUrl, serverMode)
  const [chosen, setChosen] = useState<Mode | null>(null)
  const mode = chosen ?? fromUrl
  const [codeFor, setCodeFor] = useState<{ email: string; requests: RequestsLeft | null } | null>(null)
  const [goingToSso, setGoingToSso] = useState(false)
  const [ssoError, setSsoError] = useState<string | null>(null)
  const [height, measure] = useHeight()
  const redirect = useSyncExternalStore(subscribeToUrl, redirectInUrl, serverRedirect)
  // False only when the API says university e-mail OTP is off; a failed read keeps the normal form.
  const [internalOtp, setInternalOtp] = useState(true)

  useEffect(() => {
    let cancelled = false
    fetchOtpPolicy()
      .then((policy) => {
        if (!cancelled && policy.internal_otp_enabled === false) setInternalOtp(false)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const startSso = async () => {
    setGoingToSso(true)
    setSsoError(null)
    try {
      // From the register side, come back to it: the form is there.
      const wanted = redirect ?? (mode === 'register' ? '/login?mode=register' : null)
      if (wanted) sessionStorage.setItem(AFTER_LOGIN_KEY, wanted)
      else sessionStorage.removeItem(AFTER_LOGIN_KEY)
      // The client secret stays on the backend, which builds the URL.
      // Full-page navigation: the ICIT login form cannot run in a frame.
      window.location.assign(await ssoApi.getAuthorizationUrl())
    } catch (failure) {
      setSsoError(translateError(failure, language))
      setGoingToSso(false)
    }
  }

  const ssoButton = (
    <button type="button" onClick={startSso} disabled={goingToSso} className="flex min-h-11 w-full items-center justify-center rounded-[10px] border border-border bg-card px-4 text-[15px] font-semibold transition-[background-color,transform] duration-150 hover:bg-muted active:scale-[0.97] disabled:opacity-60">
      {t.sso}
    </button>
  )

  // The session is already in the cookies the server just set; only go home.
  const signIn = ({ role }: VerifiedLogin) => {
    toast.success(t.signedIn)
    setSent(null)
    // A student who came to register stays on the card, where the form now shows.
    if (mode === 'register' && role === 'student' && !redirect) {
      setCodeFor(null)
      void refresh()
      return
    }
    window.location.href = safeRedirect(redirect, role)
  }

  return (
    <div className="glass w-full max-w-[500px] rounded-2xl border p-4 shadow-lg sm:p-7">
      <fieldset className="relative grid grid-cols-2 rounded-full bg-muted p-1">
        <legend className="sr-only">{t.switcher}</legend>
        <span
          aria-hidden
          className={cn(
            'absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-card shadow-sm dark:bg-input transition-[translate] duration-[340ms] ease-out motion-reduce:transition-none',
            mode === 'register' && 'translate-x-full'
          )}
        />
        {(['login', 'register'] as const).map((value) => (
          <label key={value} className="relative grid min-h-11 cursor-pointer place-items-center rounded-full text-sm font-semibold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
            <input
              type="radio"
              name="auth-mode"
              value={value}
              checked={mode === value}
              onChange={() => setChosen(value)}
              className="absolute inset-0 cursor-pointer appearance-none rounded-full"
            />
            <span className={cn('pointer-events-none relative', mode !== value && 'text-muted-foreground')}>
              {value === 'login' ? t.signInTab : t.registerTab}
            </span>
          </label>
        ))}
      </fieldset>

      <div className="mt-5 overflow-hidden transition-[height] duration-[340ms] ease-out motion-reduce:transition-none" style={{ height }}>
        {/* padding keeps focus rings inside the clipped box */}
        <div ref={measure} className="p-1">
          <motion.div key={mode} initial={chosen ? { opacity: 0, x: mode === 'register' ? 18 : -18 } : false} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22 }} className="space-y-4">
            {mode === 'login' ? (
              <>
                <div>
                  <h1 className="text-2xl font-bold">{t.signInTitle}</h1>
                  <p className="mt-1 text-sm text-muted-foreground">{internalOtp ? t.signInLead : t.signInLeadSsoOnly}</p>
                </div>
                {/* E-mail code first (R23 item 20); with university OTP off the ICIT button leads, as before. */}
                {internalOtp ? (
                  <>
                    <EmailCodeForm onSent={(email, requests) => setCodeFor({ email, requests })} />
                    <p className="flex items-center gap-2 text-[13px] text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">{t.or}</p>
                    {ssoButton}
                    {ssoError && (
                      <p role="alert" className="text-sm font-medium text-destructive">
                        {ssoError}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    {ssoButton}
                    {ssoError && (
                      <p role="alert" className="text-sm font-medium text-destructive">
                        {ssoError}
                      </p>
                    )}
                    <p className="flex items-center gap-2 text-[13px] text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">{t.orMentor}</p>
                    <EmailCodeForm onSent={(email, requests) => setCodeFor({ email, requests })} />
                  </>
                )}
                <p className="text-xs text-muted-foreground">{internalOtp ? t.mentorNote : t.mentorNoteSsoOnly}</p>
                <DevLoginPanel redirect={redirect} />
              </>
            ) : (
              <>
                <div>
                  <p className="text-[13px] text-muted-foreground">{t.registerEyebrow}</p>
                  <h1 className="mt-1 text-[22px] font-bold">{t.registerTitle}</h1>
                </div>
                {sent ? (
                  <RegistrationSent data={sent} />
                ) : user?.role === 'student' ? (
                  <RegistrationPanel
                    onSent={(result) => {
                      setSent(result)
                      clearExpired()
                    }}
                  />
                ) : (
                  <>
                  <ol className="space-y-2">
                    {t.registerSteps.map((step, index) => (
                      <li key={step} className="flex gap-3 text-sm">
                        <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary-text">
                          {index + 1}
                        </span>
                        {step}
                      </li>
                    ))}
                  </ol>
                  {internalOtp ? (
                    <EmailCodeForm onSent={(email, requests) => setCodeFor({ email, requests })} />
                  ) : (
                    <div className="space-y-3">
                      <p className="text-sm text-muted-foreground">{t.registerSsoOnly}</p>
                      {ssoButton}
                      {ssoError && (
                        <p role="alert" className="text-sm font-medium text-destructive">
                          {ssoError}
                        </p>
                      )}
                    </div>
                  )}
                  </>
                )}
                <p className="text-center text-[13px] text-muted-foreground">
                  {t.haveAccount}{' '}
                  <button type="button" onClick={() => setChosen('login')} className="min-h-11 font-semibold text-primary-text underline underline-offset-4">
                    {t.signInTitle}
                  </button>
                </p>
              </>
            )}
          </motion.div>
        </div>
      </div>

      {codeFor !== null && <OtpDialog email={codeFor.email} initialRequests={codeFor.requests} onClose={() => setCodeFor(null)} onVerified={signIn} />}
      <BlockingPopup open={goingToSso} kind="sso" message={t.ssoGoing} onRetry={startSso} onClose={() => setGoingToSso(false)} />
    </div>
  )
}
