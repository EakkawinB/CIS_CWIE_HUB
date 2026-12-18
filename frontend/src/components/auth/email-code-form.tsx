'use client'

import { useState, type FormEvent } from 'react'
import { authApi } from '@/lib/api'
import type { RequestsLeft } from './otp-dialog'
import { translateError } from '@/lib/auth-errors'
import { authCopy } from '@/lib/copy/auth'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'
import { requestsLeft } from './otp-dialog'

/** Asks for a code; the reply is the same whether or not the address is known. */
export function useCodeRequest(onSent: (email: string, requests: RequestsLeft | null) => void) {
  const { language } = useLanguage()
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const send = async (event?: FormEvent) => {
    event?.preventDefault()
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
      const sent = await authApi.requestOtp(email, { signal: abort.signal })
      onSent(email, requestsLeft(sent))
    } catch (failure) {
      setError(translateError(failure, language))
    } finally {
      window.clearTimeout(timer)
      setSending(false)
    }
  }

  return { email, setEmail, sending, error, send }
}

export function EmailCodeForm({ onSent }: { onSent: (email: string, requests: RequestsLeft | null) => void }) {
  const { language } = useLanguage()
  const t = authCopy[language]
  const { email, setEmail, sending, error, send } = useCodeRequest(onSent)

  return (
    <form onSubmit={send} className="space-y-3">
      <div>
        <label htmlFor="sign-in-email" className="text-sm font-semibold">
          {t.email}
        </label>
        <div className="mt-1">
          <input
            id="sign-in-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="min-h-11 w-full rounded-[10px] border border-border bg-card px-3 text-[15px] outline-none transition-[border-color,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <button type="submit" disabled={sending} className="min-h-11 w-full rounded-[10px] bg-primary px-4 text-[15px] font-semibold text-primary-foreground transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.97] disabled:opacity-60">
        {sending ? t.sending : t.sendCode}
      </button>
    </form>
  )
}
