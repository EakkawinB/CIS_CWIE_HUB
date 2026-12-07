'use client'

import { useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileUp,
  ShieldCheck,
} from 'lucide-react'
import {
  DashboardButton,
  DashboardInput,
} from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'
import { ApiError, registrationApi } from '@/lib/api'

const MAX_BYTES = 5 * 1024 * 1024
const ACCEPTED_TYPES = ['application/pdf', 'image/jpeg', 'image/png']
const MIN_GPAX = 2.25

interface RegisterCardProps {
  onBackToLogin: () => void
}

export function RegisterCard({ onBackToLogin }: RegisterCardProps) {
  const { language } = useLanguage()
  const t = getTranslation(language)
  const errors = t.register.errors

  const [studentCode, setStudentCode] = useState('')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [gpax, setGpax] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [timedOut, setTimedOut] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const handleFileChange = (selected: File | null) => {
    setError(null)
    if (!selected) {
      setFile(null)
      return
    }
    if (!ACCEPTED_TYPES.includes(selected.type)) {
      setFile(null)
      setError(errors.fileType)
      return
    }
    if (selected.size > MAX_BYTES) {
      setFile(null)
      setError(errors.fileTooLarge)
      return
    }
    setFile(selected)
  }

  const mapError = (err: unknown): string => {
    if (err instanceof ApiError) {
      if (err.statusCode === 0) return errors.network
      if (err.statusCode === 403) return errors.gpaxTooLow
      if (err.statusCode === 404) return errors.studentNotFound
      if (err.statusCode === 409) return errors.duplicate
      if (err.statusCode === 422) return errors.invalidFile
    }
    return errors.unknown
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setError(null)

    const code = studentCode.trim()
    const name = fullName.trim()
    const mail = email.trim()
    const gpaxValue = Number(gpax)

    if (!code || !name || !mail || !gpax || !file) {
      setError(errors.required)
      return
    }
    if (!/^\d{8,13}$/.test(code)) {
      setError(errors.studentCode)
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      setError(errors.email)
      return
    }
    if (Number.isNaN(gpaxValue) || gpaxValue < 0 || gpaxValue > 4) {
      setError(errors.gpaxInvalid)
      return
    }
    if (gpaxValue < MIN_GPAX) {
      setError(errors.gpaxTooLow)
      return
    }

    const form = new FormData()
    form.append('student_code', code)
    form.append('full_name', name)
    form.append('email', mail)
    form.append('declared_gpax', gpaxValue.toFixed(2))
    form.append('transcript', file)

    setSubmitting(true)
    setTimedOut(false)
    const abortController = new AbortController()
    const timeoutId = window.setTimeout(() => {
      setTimedOut(true)
      abortController.abort()
    }, 15_000)

    try {
      await registrationApi.submit(form, { signal: abortController.signal })
      setSubmitted(true)
    } catch (err) {
      if (timedOut) {
        setError(
          language === 'th'
            ? 'ส่งคำขอใช้เวลานานเกินกำหนด กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่'
            : 'The request took too long. Check your connection and try again.'
        )
      } else {
        setError(mapError(err))
      }
    } finally {
      window.clearTimeout(timeoutId)
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div className="text-left" role="status" aria-live="polite">
        <div className="grid size-11 place-items-center rounded-xl bg-success/10 text-success ring-1 ring-success/20">
          <CheckCircle2 className="size-5" />
        </div>
        <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-foreground">
          {t.register.successTitle}
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {t.register.successDesc}
        </p>
        <DashboardButton
          type="button"
          variant="outline"
          size="lg"
          onClick={onBackToLogin}
          className="mt-6 w-full"
        >
          <ArrowLeft className="size-4" />
          {t.register.backToLogin}
        </DashboardButton>
      </div>
    )
  }

  return (
    <div className="text-left">
      <div className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
        <FileUp className="size-5" />
      </div>

      <h1 className="mt-5 text-balance font-display text-2xl font-bold tracking-tight text-foreground">
        {t.register.title}
      </h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        {t.register.subtitle}
      </p>

      <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-foreground">
        <ShieldCheck className="size-3.5 text-success" />
        {t.register.criteria}
      </p>

      {error ? (
        <div
          role="alert"
          aria-live="assertive"
          className="mt-4 flex items-start gap-3 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <div className="min-w-0 flex-1">
            <p>{error}</p>
            {timedOut ? (
              <button
                type="button"
                onClick={() => {
                  setError(null)
                  setTimedOut(false)
                  document
                    .getElementById('registration-form')
                    ?.dispatchEvent(
                      new Event('submit', { bubbles: true, cancelable: true })
                    )
                }}
                className="mt-2 rounded-lg border border-destructive/25 px-3 py-1.5 text-xs font-semibold text-destructive transition hover:bg-destructive/10"
              >
                {language === 'th' ? 'ลองอีกครั้ง' : 'Try again'}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <form id="registration-form" onSubmit={handleSubmit} className="mt-5 grid gap-4" noValidate>
        <DashboardInput
          required
          type="text"
          inputMode="numeric"
          label={t.register.studentCode}
          value={studentCode}
          onChange={(event) => setStudentCode(event.target.value)}
          placeholder={t.register.studentCodePlaceholder}
          disabled={submitting}
          size="lg"
        />
        <DashboardInput
          required
          type="text"
          label={t.register.fullName}
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          placeholder={t.register.fullNamePlaceholder}
          disabled={submitting}
          size="lg"
        />
        <DashboardInput
          required
          type="email"
          label={t.register.email}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder={t.register.emailPlaceholder}
          disabled={submitting}
          size="lg"
        />
        <DashboardInput
          required
          type="number"
          min="0"
          max="4"
          step="0.01"
          label={t.register.gpax}
          value={gpax}
          onChange={(event) => setGpax(event.target.value)}
          placeholder={t.register.gpaxPlaceholder}
          disabled={submitting}
          size="lg"
        />

        <div className="space-y-1.5">
          <label htmlFor="registration-transcript" className="block text-sm font-semibold text-foreground">
            {t.register.transcript}
          </label>
          <input
            ref={fileInputRef}
            id="registration-transcript"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            onChange={(event) => handleFileChange(event.target.files?.[0] ?? null)}
            className="sr-only"
            disabled={submitting}
          />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
            <DashboardButton
              type="button"
              variant="outline"
              size="lg"
              onClick={() => fileInputRef.current?.click()}
              disabled={submitting}
              className="shrink-0"
            >
              <FileUp className="size-4" />
              {t.register.transcriptChoose}
            </DashboardButton>
            <span className="min-w-0 break-all text-xs leading-5 text-muted-foreground">
              {file ? file.name : t.register.transcriptNone}
            </span>
          </div>
          <p className="text-xs leading-5 text-muted-foreground">
            {t.register.transcriptHint}
          </p>
        </div>

        <DashboardButton
          type="submit"
          size="lg"
          disabled={submitting}
          loading={submitting}
          className="mt-1 w-full"
        >
          {submitting ? t.register.submitting : t.register.submit}
        </DashboardButton>
      </form>
    </div>
  )
}
