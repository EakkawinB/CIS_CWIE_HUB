'use client'

import { useRef, useState } from 'react'
import { motion } from 'motion/react'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileUp,
  Loader2,
  ShieldCheck,
} from 'lucide-react'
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
    try {
      await registrationApi.submit(form)
      setSubmitted(true)
    } catch (err) {
      setError(mapError(err))
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="text-left"
      >
        <div className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <CheckCircle2 className="size-5" />
        </div>
        <h1 className="mt-5 font-display text-2xl font-bold">
          {t.register.successTitle}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {t.register.successDesc}
        </p>
        <button
          type="button"
          onClick={onBackToLogin}
          className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-border text-sm font-semibold transition hover:bg-surface"
        >
          <ArrowLeft className="size-4" />
          {t.register.backToLogin}
        </button>
      </motion.div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="text-left"
    >
      <div className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
        <FileUp className="size-5" />
      </div>

      <h1 className="mt-5 text-balance font-display text-2xl font-bold">
        {t.register.title}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {t.register.subtitle}
      </p>

      <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-primary">
        <ShieldCheck className="size-3.5" />
        {t.register.criteria}
      </p>

      {error && (
        <div className="mt-4 flex items-start gap-3 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 grid gap-4" noValidate>
        <label className="flex flex-col gap-2 text-sm font-semibold">
          {t.register.studentCode}
          <input
            required
            type="text"
            inputMode="numeric"
            value={studentCode}
            onChange={(e) => setStudentCode(e.target.value)}
            placeholder={t.register.studentCodePlaceholder}
            className="h-11 w-full rounded-xl border border-input bg-background px-4 font-normal outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
            disabled={submitting}
          />
        </label>

        <label className="flex flex-col gap-2 text-sm font-semibold">
          {t.register.fullName}
          <input
            required
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder={t.register.fullNamePlaceholder}
            className="h-11 w-full rounded-xl border border-input bg-background px-4 font-normal outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
            disabled={submitting}
          />
        </label>

        <label className="flex flex-col gap-2 text-sm font-semibold">
          {t.register.email}
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t.register.emailPlaceholder}
            className="h-11 w-full rounded-xl border border-input bg-background px-4 font-normal outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
            disabled={submitting}
          />
        </label>

        <label className="flex flex-col gap-2 text-sm font-semibold">
          {t.register.gpax}
          <input
            required
            type="number"
            min="0"
            max="4"
            step="0.01"
            value={gpax}
            onChange={(e) => setGpax(e.target.value)}
            placeholder={t.register.gpaxPlaceholder}
            className="h-11 w-full rounded-xl border border-input bg-background px-4 font-normal outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
            disabled={submitting}
          />
        </label>

        <div className="flex flex-col gap-2 text-sm font-semibold">
          {t.register.transcript}
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
            className="sr-only"
            disabled={submitting}
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={submitting}
              className="h-11 shrink-0 rounded-xl border border-border px-4 text-sm font-semibold transition hover:bg-surface disabled:opacity-50"
            >
              {t.register.transcriptChoose}
            </button>
            <span className="truncate text-xs font-normal text-muted-foreground">
              {file ? file.name : t.register.transcriptNone}
            </span>
          </div>
          <span className="text-xs font-normal text-muted-foreground">
            {t.register.transcriptHint}
          </span>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              {t.register.submitting}
            </>
          ) : (
            t.register.submit
          )}
        </button>
      </form>
    </motion.div>
  )
}
