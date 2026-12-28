'use client'

import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { Clock, Lock, Mail, TimerOff, X } from 'lucide-react'
import { BlockingPopup } from '@/components/feedback/blocking-popup'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'
import { ApiError, authApi } from '@/lib/api'
import { getTranslation } from '@/lib/translations'
import { translateError } from '@/lib/auth-errors'
import { authCopy } from '@/lib/copy/auth'
import { useLanguage } from '@/lib/language-context'
import { fetchOtpPolicy, type OtpPolicy } from '@/lib/public-api'
import { cn } from '@/lib/utils'

export interface VerifiedLogin {
  email: string
  role: string
  profile_id: number | string
}

export interface RequestsLeft {
  remaining: number
  warning: boolean
}

/** What request-otp says about the code requests left; null when it says nothing. */
export function requestsLeft(response: { requests_remaining?: number; request_warning?: boolean }): RequestsLeft | null {
  return typeof response.requests_remaining === 'number'
    ? { remaining: response.requests_remaining, warning: Boolean(response.request_warning) }
    : null
}

const EMPTY = ['', '', '', '', '', '']
// Only used to pace the resend button if the policy cannot be read.
const RESEND_FALLBACK_SECONDS = 30

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
const minutes = (seconds: number) => Math.round(seconds / 60)

/** The current moment and the one `seconds` later, read together. */
function lockWindow(seconds: number) {
  const now = Date.now()
  return { now, until: now + seconds * 1000 }
}

const primary = 'min-h-11 w-full rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50'
const link = 'font-semibold text-primary-text underline underline-offset-2 disabled:text-muted-foreground disabled:no-underline'

interface OtpDialogProps {
  email: string
  initialRequests?: RequestsLeft | null
  onClose: () => void
  onVerified: (login: VerifiedLogin) => void
}

/** Mounted while a code is pending, so every state starts fresh each time. */
export function OtpDialog({ email, initialRequests = null, onClose, onVerified }: OtpDialogProps) {
  const { language } = useLanguage()
  const t = authCopy[language]
  const inputs = useRef<(HTMLInputElement | null)[]>([])
  const [digits, setDigits] = useState(EMPTY)
  const [policy, setPolicy] = useState<OtpPolicy | null>(null)
  const [sentAt, setSentAt] = useState(() => Date.now())
  const [now, setNow] = useState(() => Date.now())
  const [lockedUntil, setLockedUntil] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [shaking, setShaking] = useState(false)
  const [verifying, setVerifying] = useState(false)
  // R23 item 23, R25: the code was right, but the student is not approved (which message).
  const [waiting, setWaiting] = useState<'registrationPending' | 'registrationRequired' | null>(null)
  const [resending, setResending] = useState(false)
  const [requests, setRequests] = useState<RequestsLeft | null>(initialRequests)
  const [tries, setTries] = useState<RequestsLeft | null>(null)
  const [requestsLockedUntil, setRequestsLockedUntil] = useState<number | null>(null)

  useEffect(() => {
    let active = true
    // Without the policy the screen simply shows no numbers.
    fetchOtpPolicy().then(
      (loaded) => active && setPolicy(loaded),
      () => {}
    )
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [])

  const elapsed = Math.max(0, Math.floor((now - sentAt) / 1000))
  const expiresLeft = policy ? Math.max(0, policy.expires_seconds - elapsed) : null
  const resendLeft = Math.max(0, (policy?.resend_seconds ?? RESEND_FALLBACK_SECONDS) - elapsed)
  const lockLeft = lockedUntil === null ? 0 : Math.max(0, Math.ceil((lockedUntil - now) / 1000))
  const requestsLockLeft = requestsLockedUntil === null ? 0 : Math.max(0, Math.ceil((requestsLockedUntil - now) / 1000))
  const complete = digits.every(Boolean)
  const view = waiting ? 'waiting' : lockLeft > 0 ? 'locked' : expiresLeft === 0 ? 'expired' : 'entry'

  const restart = () => {
    setDigits(EMPTY)
    setError(null)
    setTries(null)
    setSentAt(Date.now())
    setNow(Date.now())
    inputs.current[0]?.focus()
  }

  const resend = async () => {
    if (resending) return
    setResending(true)
    setError(null)
    try {
      const sent = await authApi.requestOtp(email)
      setRequests(requestsLeft(sent))
      restart()
      toast.info(t.resent)
    } catch (failure) {
      if (failure instanceof ApiError && failure.statusCode === 429 && failure.retryAfterSeconds) {
        const lock = lockWindow(failure.retryAfterSeconds)
        setNow(lock.now)
        setRequestsLockedUntil(lock.until)
        setRequests({ remaining: 0, warning: true })
      }
      setError(translateError(failure, language))
    } finally {
      setResending(false)
    }
  }

  const verify = async () => {
    if (!complete || verifying) return
    setVerifying(true)
    setError(null)
    try {
      // The answer carries the session cookies; the body only says where to go next.
      const answer = await authApi.verifyOtp(email, digits.join(''))
      const role = answer.active_role ?? answer.role
      if (!role || !answer.profile_id) throw new Error('verify-otp answered without a session')
      onVerified({ email, role, profile_id: answer.profile_id })
      // The popup stays up while the browser moves to the next page.
    } catch (failure) {
      setVerifying(false)
      const key = failure instanceof ApiError ? failure.message : ''
      if (key === 'login.errors.registrationPending' || key === 'login.errors.registrationRequired') {
        setWaiting(key === 'login.errors.registrationPending' ? 'registrationPending' : 'registrationRequired')
        return
      }
      if (failure instanceof ApiError && key === 'login.errors.otpLocked') {
        const seconds = failure.retryAfterSeconds ?? policy?.lock_seconds
        if (seconds) {
          const lock = lockWindow(seconds)
          setNow(lock.now)
          setLockedUntil(lock.until)
          return
        }
      }
      const wrong = key === 'login.errors.otpInvalid' || key === 'login.errors.invalidOTP' || key === 'login.errors.otpExpired'
      const attempts = failure instanceof ApiError ? failure.attempts : undefined
      setTries(wrong && attempts ? { remaining: attempts.remaining, warning: attempts.warning } : null)
      setShaking(wrong)
      setError(wrong ? (attempts ? t.wrongCodeLeft(attempts.remaining) : t.wrongCode) : translateError(failure, language))
    }
  }

  const write = (from: number, text: string) => {
    const typed = text.replace(/\D/g, '').slice(0, 6 - from).split('')
    setDigits((current) => {
      const next = [...current]
      if (typed.length === 0) next[from] = ''
      typed.forEach((digit, offset) => (next[from + offset] = digit))
      return next
    })
    if (typed.length > 0) inputs.current[Math.min(from + typed.length, 5)]?.focus()
  }

  const onKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      event.preventDefault()
      write(index - 1, '')
      inputs.current[index - 1]?.focus()
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()
      inputs.current[index - 1]?.focus()
    } else if (event.key === 'ArrowRight' && index < 5) {
      event.preventDefault()
      inputs.current[index + 1]?.focus()
    } else if (event.key === 'Enter') {
      event.preventDefault()
      void verify()
    }
  }

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault()
    write(0, event.clipboardData.getData('text'))
  }

  const first = () => inputs.current[0] ?? true

  return (
    <Dialog open onOpenChange={(open) => !open && !verifying && onClose()}>
      <DialogContent data-testid="otp-dialog" initialFocus={first} className="sm:w-[min(420px,calc(100vw-2rem))]">
        <DialogClose aria-label={t.close} className="absolute right-2 top-2 grid size-11 place-items-center rounded-lg hover:bg-muted">
          <X className="size-4" aria-hidden />
        </DialogClose>

        {view === 'waiting' && (
          // The code is used up, so there is nothing left to type: only the message.
          <div className="flex flex-col items-center gap-3 px-6 pt-4 text-center">
            <span aria-hidden className="grid size-11 place-items-center rounded-full bg-warning-bg text-warning">
              <Clock className="size-5" strokeWidth={1.75} />
            </span>
            <DialogTitle className="text-base font-semibold">{getTranslation(language).login.errors[waiting ?? 'registrationPending']}</DialogTitle>
          </div>
        )}

        {view === 'entry' && (
          <div className="space-y-3">
            <DialogTitle className="flex items-center gap-1.5 pr-10 text-base font-semibold">
              <Mail className="size-[18px]" strokeWidth={1.5} aria-hidden />
              {t.codeTitle}
            </DialogTitle>
            <DialogDescription className="text-[13px] text-muted-foreground [overflow-wrap:anywhere]">{t.codeSent(email)}</DialogDescription>
            <div
              className={cn('grid grid-cols-6 gap-1.5', shaking && 'otp-shake')}
              onAnimationEnd={() => setShaking(false)}
              role="group"
              aria-label={t.codeTitle}
            >
              {digits.map((digit, index) => (
                <input
                  key={index}
                  ref={(node) => {
                    inputs.current[index] = node
                  }}
                  value={digit}
                  aria-label={t.digit(index + 1)}
                  aria-invalid={error ? true : undefined}
                  inputMode="numeric"
                  autoComplete={index === 0 ? 'one-time-code' : 'off'}
                  onChange={(event) => write(index, event.target.value.slice(digit ? -1 : 0))}
                  onKeyDown={(event) => onKeyDown(index, event)}
                  onPaste={onPaste}
                  onFocus={(event) => event.target.select()}
                  className="h-11 min-w-0 rounded-[10px] border border-border bg-card text-center text-base font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive aria-invalid:text-destructive"
                />
              ))}
            </div>
            {error && (
              <p role="alert" className="flex items-center gap-1.5 text-[13px] text-destructive">
                <X className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
                {error}
              </p>
            )}
            {tries?.warning && (
              <p data-testid="otp-tries-warning" role="status" className="text-[13px] text-warning">
                {t.triesWarning(policy ? minutes(policy.lock_seconds) : null)}
              </p>
            )}
            <button type="button" onClick={verify} disabled={!complete || verifying} className={primary}>
              {t.verify}
            </button>
            <p className="text-center text-[13px] text-muted-foreground">
              {[
                expiresLeft === null ? null : t.expiresIn(clock(expiresLeft)),
                resendLeft > 0 ? (requests && requestsLockLeft === 0 ? t.resendInWith(clock(resendLeft), requests.remaining) : t.resendIn(clock(resendLeft))) : null,
                resendLeft === 0 && requests && requestsLockLeft === 0 ? t.requestsLeft(requests.remaining) : null,
                policy ? t.lockRule(policy.max_attempts, minutes(policy.lock_seconds)) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {requests?.warning && requestsLockLeft === 0 && (
              <p data-testid="otp-requests-warning" role="status" className="text-[13px] text-warning">
                {t.requestsWarning}
              </p>
            )}
            {requestsLockLeft > 0 && (
              <p data-testid="otp-requests-locked" role="status" className="text-sm font-semibold tabular-nums text-destructive">
                {t.requestsLocked(clock(requestsLockLeft))}
              </p>
            )}
            {(resendLeft === 0 || error || requestsLockLeft > 0) && (
              <p className="text-center text-[13px] text-muted-foreground">
                {t.codeExpiredAsk}{' '}
                <button type="button" onClick={resend} disabled={resendLeft > 0 || resending || requestsLockLeft > 0} className={link}>
                  {t.resend}
                </button>
              </p>
            )}
          </div>
        )}

        {view === 'expired' && policy && (
          <div className="flex flex-col items-center gap-3 pt-4 text-center">
            <span aria-hidden className="grid size-11 place-items-center rounded-full bg-warning-bg text-warning">
              <TimerOff className="size-5" strokeWidth={1.75} />
            </span>
            <DialogTitle className="text-base font-semibold">{t.expiredTitle}</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">{t.expiredBody(minutes(policy.expires_seconds))}</DialogDescription>
            {error && (
              <p role="alert" className="text-sm font-semibold text-destructive">
                {error}
              </p>
            )}
            <button type="button" onClick={resend} disabled={resending || requestsLockLeft > 0} className={primary}>
              {t.resend}
            </button>
          </div>
        )}

        {view === 'locked' && (
          <div className="flex flex-col items-center gap-3 pt-4 text-center">
            <span aria-hidden className="grid size-11 place-items-center rounded-full bg-destructive-bg text-destructive">
              <Lock className="size-5" strokeWidth={1.75} />
            </span>
            <DialogTitle className="text-base font-semibold">{t.lockedTitle}</DialogTitle>
            <p className="otp-breathe text-[28px] font-bold tabular-nums text-destructive" role="timer">
              {clock(lockLeft)}
            </p>
            {policy && <DialogDescription className="text-sm text-muted-foreground">{t.lockedBody(policy.max_attempts, minutes(policy.lock_seconds))}</DialogDescription>}
            <button type="button" disabled aria-disabled="true" className={primary}>
              {t.resend}
            </button>
          </div>
        )}

        <BlockingPopup open={verifying} kind="otp" message={t.verifying} onRetry={() => setVerifying(false)} onClose={() => setVerifying(false)} />
      </DialogContent>
    </Dialog>
  )
}
