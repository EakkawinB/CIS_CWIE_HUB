'use client'

import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { X, AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react'
import { LoadingIndicator } from '@/components/loading-state'
import { authApi, ApiError } from '@/lib/api'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'

export interface VerifiedLogin {
  email: string
  role: string
  profile_id: number | string
  access_token?: string
}

interface OTPVerificationModalProps {
  isOpen: boolean
  email: string
  onClose: () => void
  onVerifySuccess?: (data: VerifiedLogin) => void
  onBackToLogin: () => void
}

const OTP_LOCKOUT_MESSAGES = {
  en: 'Too many incorrect OTP attempts. This account is temporarily locked. Please try again later.',
  th: 'คุณป้อนรหัส OTP ผิดหลายครั้ง บัญชีนี้ถูกล็อกชั่วคราว กรุณาลองอีกครั้งภายหลัง',
} as const

const OTP_RATE_LIMIT_MESSAGES = {
  en: 'Too many requests. Please try again later.',
  th: 'คำขอมากเกินไป กรุณาลองใหม่ภายหลัง',
} as const

export function OTPVerificationModal({
  isOpen,
  email,
  onClose,
  onVerifySuccess,
  onBackToLogin,
}: OTPVerificationModalProps) {
  const { language } = useLanguage()
  const t = getTranslation(language)
  const tModal = t.otpModal

  const [otp, setOtp] = useState(['', '', '', '', '', ''])
  const [timeLeft, setTimeLeft] = useState(30)
  const [isResendActive, setIsResendActive] = useState(false)
  const [isVerifying, setIsVerifying] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [maskEmail, setMaskEmail] = useState(true)
  const [isResendDisabledByRequest, setIsResendDisabledByRequest] = useState(false)
  const inputRefs = useRef<(HTMLInputElement | null)[]>([])
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null)

  // Initialize countdown when modal opens
  useEffect(() => {
    if (isOpen && !isResendActive) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the form when the dialog opens; rewritten in feat/landing-login
      setTimeLeft(30)
      setOtp(['', '', '', '', '', ''])
      setErrorMessage('')
      setSuccessMessage('')
      inputRefs.current[0]?.focus()
    }

    return () => {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current)
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- adding isResendActive would clear the typed code when resend unlocks; rewritten in feat/landing-login
  }, [isOpen])

  // Countdown timer
  useEffect(() => {
    if (!isOpen) return

    if (timeLeft <= 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- unlocks resend when the countdown ends; rewritten in feat/landing-login
      setIsResendActive(true)
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current)
      }
      return
    }

    countdownIntervalRef.current = setInterval(() => {
      setTimeLeft((prev) => prev - 1)
    }, 1000)

    return () => {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current)
      }
    }
  }, [timeLeft, isOpen])

  // Format time as m:ss
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  // Mask email for privacy
  const getMaskedEmail = () => {
    if (!maskEmail) return email
    const [name, domain] = email.split('@')
    if (!name || !domain) return email
    const visibleChars = Math.max(1, Math.floor(name.length / 3))
    const masked = name.slice(0, visibleChars) + '*'.repeat(name.length - visibleChars)
    return `${masked}@${domain}`
  }

  // Handle digit input
  const handleInput = (index: number, value: string) => {
    // Strip non-digits
    const digit = value.replace(/\D/g, '')

    if (digit.length > 1) {
      // Handle paste - spread digits across boxes
      const digits = digit.slice(0, 6).split('')
      const newOtp = [...otp]
      digits.forEach((d, i) => {
        if (index + i < 6) {
          newOtp[index + i] = d
        }
      })
      setOtp(newOtp)
      // Focus the last filled box
      const lastFilledIndex = Math.min(index + digits.length - 1, 5)
      inputRefs.current[lastFilledIndex]?.focus()
    } else {
      // Single digit
      const newOtp = [...otp]
      newOtp[index] = digit
      setOtp(newOtp)

      // Auto-advance to next box if digit is entered
      if (digit && index < 5) {
        inputRefs.current[index + 1]?.focus()
      }
    }
  }

  // Handle backspace and arrow keys
  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault()
      if (otp[index] === '' && index > 0) {
        // Move to previous box if current is empty
        inputRefs.current[index - 1]?.focus()
        const newOtp = [...otp]
        newOtp[index - 1] = ''
        setOtp(newOtp)
      } else {
        // Clear current box
        const newOtp = [...otp]
        newOtp[index] = ''
        setOtp(newOtp)
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault()
      inputRefs.current[index - 1]?.focus()
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault()
      inputRefs.current[index + 1]?.focus()
    } else if (e.key === 'Enter' && isComplete) {
      e.preventDefault()
      handleVerify()
    }
  }

  // Handle paste event
  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    const pastedData = e.clipboardData.getData('text')
    const digits = pastedData.replace(/\D/g, '').slice(0, 6).split('')

    if (digits.length > 0) {
      const newOtp = [...otp]
      digits.forEach((d, i) => {
        newOtp[i] = d
      })
      setOtp(newOtp)

      // Focus the last filled box
      const lastFilledIndex = Math.min(digits.length - 1, 5)
      inputRefs.current[lastFilledIndex]?.focus()
    }
  }

  // Check if all boxes are filled
  const isComplete = otp.every((digit) => digit !== '')

  // Handle verify
  const handleVerify = async () => {
    if (!isComplete || isVerifying) return

    setIsVerifying(true)
    setErrorMessage('')
    setSuccessMessage('')

    try {
      const code = otp.join('')
      const response = await authApi.verifyOtp(email, code)

      // Verify response has required fields
      const { role, profile_id, access_token } = response
      if (!role || !profile_id) {
        throw new Error('Invalid response from server: missing role or profile_id')
      }

      setSuccessMessage(tModal.emailVerified)
      setTimeout(() => {
        onVerifySuccess?.({
          email,
          role,
          profile_id,
          access_token,
        })
        onClose()
      }, 1500)
    } catch (error) {
      setErrorMessage(resolveErrorMessage(error))
      console.error('OTP verification error:', error)
    } finally {
      setIsVerifying(false)
    }
  }

  // Resolve API errors into the current language. ApiError.message carries an
  // i18n key such as "login.errors.otpInvalid" (same scheme as login-card).
  const resolveErrorMessage = (error: unknown): string => {
    const t = getTranslation(language)

    if (error instanceof ApiError) {
      const detail = error.detail?.replace(/\s+/g, ' ').trim().toLowerCase() ?? ''

      // Backend returns specific 429 details for account lockout and request
      // throttling. Preserve that meaning instead of collapsing both cases into
      // the generic unknown-error translation.
      if (
        detail.includes('ล็อกชั่วคราว') ||
        detail.includes('temporarily locked') ||
        detail.includes('too many incorrect otp attempts')
      ) {
        return OTP_LOCKOUT_MESSAGES[language]
      }

      if (
        detail.includes('คำขอมากเกินไป') ||
        detail.includes('มากเกินไป') ||
        detail.includes('too many requests')
      ) {
        return OTP_RATE_LIMIT_MESSAGES[language]
      }
    }

    if (error instanceof ApiError && error.message.startsWith('login.errors.')) {
      let value: unknown = t
      for (const key of error.message.split('.')) {
        if (value && typeof value === 'object' && key in (value as Record<string, unknown>)) {
          value = (value as Record<string, unknown>)[key]
        } else {
          console.error('OTP verification failed', error)
          return t.login.errors.unknownError
        }
      }
      if (typeof value === 'string') return value
      console.error('OTP verification failed', error)
      return t.login.errors.unknownError
    }

    if (error instanceof ApiError) {
      console.error('OTP verification failed', error)
      return t.login.errors.unknownError
    }
    if (error instanceof Error) {
      console.error('OTP verification failed', error)
      return t.login.errors.unknownError
    }
    return t.login.errors.unknownError
  }

  // Handle resend
  const handleResend = async () => {
    if (isResending || isResendDisabledByRequest) return

    setIsResending(true)
    setErrorMessage('')
    setSuccessMessage('')
    setIsResendDisabledByRequest(true)

    try {
      await authApi.requestOtp(email)

      // Reset UI
      setOtp(['', '', '', '', '', ''])
      setTimeLeft(30)
      setIsResendActive(false)
      setSuccessMessage(tModal.newCodeSent)
      inputRefs.current[0]?.focus()

      // Re-enable resend after a short delay
      setTimeout(() => {
        setIsResendDisabledByRequest(false)
      }, 1000)
    } catch (error) {
      setErrorMessage(resolveErrorMessage(error))
      setIsResendDisabledByRequest(false)
      console.error('Resend OTP error:', error)
    } finally {
      setIsResending(false)
    }
  }

  // Handle close button
  const handleCloseModal = () => {
    if (!isVerifying && !isResending) {
      setOtp(['', '', '', '', '', ''])
      setErrorMessage('')
      setSuccessMessage('')
      onClose()
    }
  }

  // Handle backdrop click
  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget && !isVerifying && !isResending) {
      handleCloseModal()
    }
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-40 bg-foreground/50 backdrop-blur-sm"
            onClick={handleBackdropClick}
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ duration: 0.3, type: 'spring', stiffness: 300, damping: 30 }}
            className="fixed inset-0 z-50 flex items-center justify-center px-4 pointer-events-none"
          >
            <div
              className="pointer-events-auto w-full max-w-md rounded-2xl border border-border bg-card shadow-lg"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Close Button */}
              <div className="absolute top-5 right-5">
                <button
                  onClick={handleCloseModal}
                  disabled={isVerifying || isResending}
                  className="flex items-center justify-center w-9 h-9 rounded-lg bg-muted hover:bg-accent text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  aria-label={tModal.close}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Content */}
              <div className="p-7 md:p-9">
                {/* Header */}
                <div className="mb-8">
                  <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-2">
                    {tModal.title}
                  </h2>
                  <p className="text-sm md:text-base text-muted-foreground">
                    {tModal.description}
                  </p>
                </div>

                {/* Email Display */}
                <div className="mb-8 flex items-center justify-between gap-2 p-3 rounded-xl bg-muted/50">
                  <span className="text-sm font-medium text-foreground">{getMaskedEmail()}</span>
                  <button
                    onClick={() => setMaskEmail(!maskEmail)}
                    className="p-1 hover:bg-muted rounded transition-colors"
                    aria-label={maskEmail ? tModal.showEmail : tModal.hideEmail}
                  >
                    {maskEmail ? (
                      <Eye className="w-4 h-4 text-muted-foreground" />
                    ) : (
                      <EyeOff className="w-4 h-4 text-muted-foreground" />
                    )}
                  </button>
                </div>

                {/* Error Message */}
                <AnimatePresence>
                  {errorMessage && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      role="alert"
                      aria-live="assertive"
                      className="mb-6 flex items-start gap-3 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <p>{errorMessage}</p>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Success Message */}
                <AnimatePresence>
                  {successMessage && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      role="status"
                      aria-live="polite"
                      className="mb-6 flex items-start gap-3 rounded-xl border border-success/20 bg-success/10 p-3 text-sm text-success"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <p>{successMessage}</p>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* OTP Input Fields */}
                <div className="mb-8">
                  <label className="block text-sm font-semibold text-foreground mb-4">
                    {tModal.enterCode}
                  </label>
                  <div className="flex gap-2 md:gap-3 justify-center">
                    {otp.map((digit, index) => (
                      <input
                        key={index}
                        ref={(el) => {
                          inputRefs.current[index] = el
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={digit}
                        onChange={(e) => handleInput(index, e.target.value)}
                        onKeyDown={(e) => handleKeyDown(index, e)}
                        onPaste={handlePaste}
                        disabled={isVerifying || isResending}
                        aria-label={`Digit ${index + 1}`}
                        className={`w-12 h-12 md:w-14 md:h-14 rounded-xl border-2 text-center text-xl md:text-2xl font-semibold tabular-nums outline-none transition-all duration-200 focus:border-primary focus:ring-4 focus:ring-primary/15 disabled:opacity-50 disabled:cursor-not-allowed ${
                          digit
                            ? 'border-primary/70 bg-primary/5 text-primary'
                            : 'border-input/70 bg-background text-foreground'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Verify Button */}
                <button
                  onClick={handleVerify}
                  disabled={!isComplete || isVerifying || isResending}
                  aria-busy={isVerifying || undefined}
                  className="mb-4 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition-all duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isVerifying ? (
                    <>
                      <LoadingIndicator size="sm" tone="primary" className="text-primary-foreground" />
                      {tModal.verifying}
                    </>
                  ) : (
                    tModal.verify
                  )}
                </button>

                {/* Resend Section */}
                <div className="mb-6 text-center text-sm">
                  {isResendActive ? (
                    <button
                      onClick={handleResend}
                      disabled={isResending || isResendDisabledByRequest || isVerifying}
                      aria-busy={isResending || undefined}
                      className="text-primary hover:text-primary/80 font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isResending ? tModal.sending : tModal.resendCode}
                    </button>
                  ) : (
                    <p className="text-muted-foreground">
                      {tModal.didntGet}{' '}
                      <span className="text-foreground font-semibold">
                        {tModal.resendIn} {formatTime(timeLeft)}
                      </span>
                    </p>
                  )}
                </div>

                {/* Back to Login Button */}
                <button
                  onClick={onBackToLogin}
                  disabled={isVerifying || isResending}
                  className="h-10 w-full rounded-lg border border-border bg-card text-sm font-semibold text-foreground transition-all duration-200 hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {tModal.backToLogin}
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
