'use client'

import { useState, type FormEvent } from 'react'
import { Mail } from 'lucide-react'
import { authApi, ApiError } from '@/lib/api'
import { translateError } from '@/lib/auth-errors'
import { authCopy } from '@/lib/copy/auth'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'

/** Asks for a code; the reply is the same whether or not the address is known. */
export function EmailCodeForm({ onSent }: { onSent: (email: string) => void }) {
  const { language } = useLanguage()
  const t = authCopy[language]
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (sending) return
    setError(null)
    if (!email.trim()) {
      setError(getTranslation(language).login.errors.emailRequired)
      return
    }
    setSending(true)
    const abort = new AbortController()
    const timer = window.setTimeout(() => abort.abort(), 15000)
    try {
      await authApi.requestOtp(email, { signal: abort.signal })
      onSent(email)
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.message === 'login.errors.requestTimeout'
          ? getTranslation(language).login.errors.requestTimeout
          : translateError(failure, language)
      )
    } finally {
      window.clearTimeout(timer)
      setSending(false)
    }
  }

  return (
    <form onSubmit={send} className="space-y-3">
      <div>
        <label htmlFor="sign-in-email" className="text-sm font-semibold">
          {t.email}
        </label>
        <div className="relative mt-1">
          <Mail aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            id="sign-in-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="min-h-11 w-full rounded-lg border border-input bg-card pl-10 pr-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <button type="submit" disabled={sending} className="min-h-11 w-full rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60">
        {sending ? t.sending : t.sendCode}
      </button>
    </form>
  )
}
