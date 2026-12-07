'use client'

import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  LockKeyhole,
  Mail,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react'
import Link from 'next/link'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'
import { authApi, ssoApi, ApiError } from '@/lib/api'
import { homeRouteForRole } from '@/lib/rbac'
import { LoadingIndicator } from '@/components/loading-state'
import { OTPVerificationModal } from './otp-verification'
import { RegisterCard } from './register-card'

// Inline helper functions for error translation and messages
const translateError = (error: unknown, language: 'en' | 'th'): string => {
  const t = getTranslation(language)

  if (error instanceof ApiError) {
    if (error.message.startsWith('login.errors.')) {
      const keys = error.message.split('.')
      try {
        let value: any = t
        for (const key of keys) {
          value = value[key]
        }
        return typeof value === 'string' ? value : error.message
      } catch {
        console.error('Login request failed', error)
        return t.login.errors.unknownError
      }
    }
    console.error('Login request failed', error)
    return t.login.errors.unknownError
  }

  if (error instanceof Error) {
    console.error('Login request failed', error)
    return t.login.errors.unknownError
  }

  return t.login.errors.unknownError
}

const getSuccessMessage = (
  action: 'otpSent' | 'otpVerified' | 'loginSuccess',
  language: 'en' | 'th'
): string => {
  const messages = {
    en: {
      otpSent: 'OTP sent successfully! Check your email.',
      otpVerified: 'OTP verified successfully!',
      loginSuccess: 'Sign in successful!',
    },
    th: {
      otpSent: 'ส่ง OTP สำเร็จแล้ว! ตรวจสอบอีเมลของคุณ',
      otpVerified: 'ตรวจสอบ OTP สำเร็จแล้ว!',
      loginSuccess: 'เข้าสู่ระบบสำเร็จแล้ว!',
    },
  }
  return messages[language][action] || messages.en[action]
}

export function LoginCard() {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [sent, setSent] = useState(false)
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [loadingButton, setLoadingButton] = useState<'sso' | null>(null)
  const [retryAction, setRetryAction] = useState<'otp' | 'sso' | null>(null)
  const [isSendingOtp, setIsSendingOtp] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [resendCountdown, setResendCountdown] = useState(0)
  const [isOTPModalOpen, setIsOTPModalOpen] = useState(false)
  const [otpModalEmail, setOtpModalEmail] = useState('')
  const countdownInterval = useRef<NodeJS.Timeout | null>(null)
  const { language } = useLanguage()
  const t = getTranslation(language)

  // Cleanup countdown on unmount
  useEffect(() => {
    return () => {
      if (countdownInterval.current) clearInterval(countdownInterval.current)
    }
  }, [])

  // Deep link support: /login?mode=register opens the registration tab directly
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('mode') === 'register') setMode('register')
  }, [])

  const switchMode = (next: 'login' | 'register') => {
    setMode(next)
    setError(null)
    setSuccess(false)
    setRetryAction(null)
  }

  // Handle countdown timer for resend
  useEffect(() => {
    if (resendCountdown > 0) {
      countdownInterval.current = setInterval(() => {
        setResendCountdown((prev) => prev - 1)
      }, 1000)
    } else {
      if (countdownInterval.current) clearInterval(countdownInterval.current)
    }

    return () => {
      if (countdownInterval.current) clearInterval(countdownInterval.current)
    }
  }, [resendCountdown])

  const handleSendOTP = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(false)

    if (!email.trim()) {
      setError(t.login.errors.emailRequired)
      return
    }

    if (isSendingOtp) return
    setIsSendingOtp(true)

    const abortController = new AbortController()
    const timeoutId = setTimeout(() => abortController.abort(), 15000)

    try {
      await authApi.requestOtp(email, { signal: abortController.signal })
      setOtpModalEmail(email)
      setIsOTPModalOpen(true)
      setSuccess(true)
      setSuccessMessage(getSuccessMessage('otpSent', language))
      setTimeout(() => setSuccess(false), 3000)
    } catch (err) {
      // timeout (AbortError) ถูกแปลงเป็น ApiError 'requestTimeout' ใน api.ts แล้ว
      setError(translateError(err, language))
      setRetryAction(
        err instanceof ApiError && err.message === 'login.errors.requestTimeout'
          ? 'otp'
          : null
      )
    } finally {
      clearTimeout(timeoutId)
      setIsSendingOtp(false)
    }
  }

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(false)

    if (!otp || otp.length !== 6) {
      setError(t.login.errors.invalidOTP)
      return
    }

    if (isSendingOtp) return
    setIsSendingOtp(true)

    try {
      const response = await authApi.verifyOtp(email, otp)
      console.log('OTP verified successfully:', response)
      setSuccess(true)
      setSuccessMessage(getSuccessMessage('otpVerified', language))
      setTimeout(() => {
        // RBAC: send each role to the area it is authorized to open.
        window.location.href = homeRouteForRole(response.role)
      }, 1500)
    } catch (err) {
      setError(translateError(err, language))
    } finally {
      setIsSendingOtp(false)
    }
  }

  const handleOTPModalVerifySuccess = async (data: any) => {
    // Redirect to dashboard after successful verification
    setIsSendingOtp(true)

    try {
      if (!data.email || !data.role || !data.profile_id) {
        throw new Error('Invalid authentication data received')
      }

      // Store the JWT token from OTP verification response
      const token = data.access_token
      if (!token) {
        throw new Error('No access token received from server')
      }

      // Store authentication data
      localStorage.setItem('cis_cwie_auth', JSON.stringify({
        email: data.email,
        role: data.role,
        profile_id: data.profile_id,
      }))
      localStorage.setItem('cis_cwie_token', token)

      setSuccess(true)
      setSuccessMessage(getSuccessMessage('loginSuccess', language))

      // Redirect after brief delay to show success message
      setTimeout(() => {
        // RBAC: send each role to the area it is authorized to open.
        window.location.href = homeRouteForRole(data.role)
      }, 1500)
    } catch (err) {
      setError(translateError(err, language))
      console.error('OTP modal verification success handler error:', err)
    } finally {
      setIsSendingOtp(false)
    }
  }

  const handleCloseOTPModal = () => {
    setIsOTPModalOpen(false)
    setOtpModalEmail('')
  }

  const handleBackToLogin = () => {
    setIsOTPModalOpen(false)
    setOtpModalEmail('')
    setEmail('')
    setError(null)
  }

  const handleResendOTP = async () => {
    setError(null)
    setSuccess(false)

    if (isSendingOtp) return
    setIsSendingOtp(true)

    try {
      await authApi.requestOtp(email)
      setResendCountdown(60)
      setSuccess(true)
      setSuccessMessage(getSuccessMessage('otpSent', language))
      setTimeout(() => setSuccess(false), 3000)
    } catch (err) {
      setError(translateError(err, language))
    } finally {
      setIsSendingOtp(false)
    }
  }

  const handleSSOLogin = async () => {
    setLoadingButton('sso')
    setError(null)
    setSuccess(false)

    try {
      // The client secret lives on the backend, so the browser asks for the
      // authorization URL instead of building it.
      const authorizationUrl = await ssoApi.getAuthorizationUrl()

      // Full-page navigation: the ICIT SSO login form cannot run in an iframe.
      window.location.assign(authorizationUrl)
    } catch (err) {
      // Never leave the button spinning forever - explain what went wrong.
      setError(translateError(err, language))
      setRetryAction(
        err instanceof ApiError && err.message === 'login.errors.requestTimeout'
          ? 'sso'
          : null
      )
      setLoadingButton(null)
    }
  }

  const handleBackToEmail = () => {
    setSent(false)
    setOtp('')
    setError(null)
    setSuccess(false)
  }

  return (
    <>
      <OTPVerificationModal
        isOpen={isOTPModalOpen}
        email={otpModalEmail}
        onClose={handleCloseOTPModal}
        onVerifySuccess={handleOTPModalVerifySuccess}
        onBackToLogin={handleBackToLogin}
      />

      <motion.div
        initial={{ opacity: 0, y: 20, filter: 'blur(6px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        transition={{ duration: 0.6 }}
        className="w-full max-w-md rounded-2xl border border-border bg-card p-7 shadow-lg md:p-9"
      >
        {/* Back to Home Link */}
        <Link
          href="/"
          className="mb-8 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          {t.login.backHome}
        </Link>

        {/* Mode switch: sign in | register */}
        <div
          role="tablist"
          aria-label="Sign in or register"
          className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-surface p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => switchMode('login')}
            className={`h-10 rounded-lg text-sm font-semibold transition ${
              mode === 'login'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {t.register.tabLogin}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => switchMode('register')}
            className={`h-10 rounded-lg text-sm font-semibold transition ${
              mode === 'register'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {t.register.tabRegister}
          </button>
        </div>

        {mode === 'register' ? (
          <RegisterCard onBackToLogin={() => switchMode('login')} />
        ) : (
        <>
        {/* Header Icon */}
        <div className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <LockKeyhole className="size-5" />
        </div>

        {/* Title and Description */}
        <h1 className="mt-5 text-balance font-display text-3xl font-bold">
          {t.login.signIn}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {t.login.accessWorkspace}
        </p>

        {/* Error Message */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              role="alert"
              aria-live="assertive"
              className="mt-4 flex items-start gap-3 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <p>{error}</p>
                {retryAction ? (
                  <button
                    type="button"
                    onClick={() => {
                      setError(null)
                      setRetryAction(null)
                      if (retryAction === 'otp') {
                        const form = document.querySelector<HTMLFormElement>('form[data-login-form]')
                        form?.requestSubmit()
                      } else {
                        void handleSSOLogin()
                      }
                    }}
                    className="mt-2 rounded-lg border border-destructive/25 px-3 py-1.5 text-xs font-semibold text-destructive transition hover:bg-destructive/10"
                  >
                    {language === 'th' ? 'ลองอีกครั้ง' : 'Try again'}
                  </button>
                ) : null}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Success Message */}
        <AnimatePresence>
          {success && successMessage && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              role="status"
              aria-live="polite"
              className="mt-4 flex items-start gap-3 rounded-xl border border-success/20 bg-success/10 p-3 text-sm text-success"
            >
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              <p>{successMessage}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Form */}
        <div className="mt-8">
          <motion.form
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
            onSubmit={handleSendOTP}
            data-login-form
          >
            <label className="flex flex-col gap-2 text-sm font-semibold">
              {t.login.universityEmail}
              <div className="relative">
                <Mail className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t.login.emailPlaceholder}
                  className="h-10 w-full rounded-lg border border-input bg-card pr-4 pl-11 font-normal outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
                  disabled={isSendingOtp || isOTPModalOpen}
                />
              </div>
            </label>
            <button
              type="submit"
              disabled={isSendingOtp || isOTPModalOpen}
              aria-busy={isSendingOtp || undefined}
              className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
            >
              {isSendingOtp ? (
                <>
                  <LoadingIndicator size="sm" tone="primary" />
                  {t.login.connecting}
                </>
              ) : (
                <>
                  {t.login.sendOTP}
                  <ArrowRight className="size-4" />
                </>
              )}
            </button>
          </motion.form>
        </div>

        {/* Divider */}
        <div className="my-7 flex items-center gap-3">
          <span className="h-px flex-1 bg-border" />
          <span className="text-xs text-muted-foreground">{t.login.orContinueWith}</span>
          <span className="h-px flex-1 bg-border" />
        </div>

        {/* Alternative Login Methods */}
        <div className="grid gap-3">
          {/* Login with ICIT SSO Button */}
          <button
            onClick={handleSSOLogin}
            disabled={loadingButton !== null || isSendingOtp}
            aria-busy={loadingButton === 'sso' || undefined}
            className="flex h-10 items-center justify-center gap-2 rounded-lg border border-border text-sm font-semibold transition hover:bg-surface disabled:opacity-50"
          >
            {loadingButton === 'sso' ? (
              <>
                <LoadingIndicator size="sm" tone="primary" />
                {t.login.connecting}
              </>
            ) : (
              <>
                <KeyRound className="size-4" />
                {t.login.loginSSO}
              </>
            )}
          </button>
        </div>

        {/* Security Notice */}
        <p className="mt-6 flex items-start gap-2 rounded-xl bg-surface p-3 text-xs leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
          {t.login.accessRestricted}
        </p>
        </>
        )}
      </motion.div>
    </>
  )
}