'use client'

import { useEffect, useState } from 'react'
import { FlaskConical } from 'lucide-react'
import { ApiError, devLoginApi } from '@/lib/api'
import { useLanguage } from '@/lib/language-context'
import { homeRouteForRole, safeRedirect } from '@/lib/rbac'
import { markSignedIn } from '@/components/feedback/page-loading'

type Account = { email: string; roles: string[] }

const TEXT = {
  th: { title: 'เข้าสู่ระบบแบบพัฒนา (เฉพาะเครื่องนี้)', account: 'บัญชี', role: 'บทบาท', go: 'เข้าสู่ระบบ', failed: 'เข้าสู่ระบบไม่สำเร็จ' },
  en: { title: 'Developer sign-in (this machine only)', account: 'Account', role: 'Role', go: 'Sign in', failed: 'Sign-in failed' },
}

/**
 * Pick any seeded account and sign in as it. The backend answers 404 for every
 * route unless APP_ENV=local and DEV_LOGIN_ENABLED=true, so anywhere else the
 * list request fails and nothing is rendered. Not in docs/ui-guide.html: it is
 * a development aid (R11), approved by Night on 2026-12-16.
 */
export function DevLoginPanel({ redirect }: { redirect: string | null }) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [accounts, setAccounts] = useState<Account[] | null>(null)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    devLoginApi
      .users()
      .then(({ users }) => {
        if (cancelled || users.length === 0) return
        setAccounts(users)
        setEmail(users[0].email)
      })
      .catch(() => undefined) // 404 or unreachable: not a dev machine, show nothing
    return () => {
      cancelled = true
    }
  }, [])

  if (!accounts) return null
  const roles = accounts.find((account) => account.email === email)?.roles ?? []

  const signIn = async () => {
    setBusy(true)
    setError(null)
    try {
      const answer = await devLoginApi.login(email, roles.length > 1 && role ? role : undefined)
      const active = answer.active_role ?? answer.role
      markSignedIn()
      window.location.assign(redirect ? safeRedirect(redirect, active) : homeRouteForRole(active))
    } catch (failure) {
      setBusy(false)
      setError(failure instanceof ApiError && failure.detail ? failure.detail : t.failed)
    }
  }

  const field = 'min-h-11 w-full rounded-lg border border-input bg-card px-3 text-sm'
  return (
    <section aria-label={t.title} className="mt-4 space-y-3 rounded-xl border border-dashed border-border p-3">
      <p className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        <FlaskConical className="size-4" aria-hidden />
        {t.title}
      </p>
      <label className="block text-sm">
        <span className="font-semibold">{t.account}</span>
        <select
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
            setRole('')
          }}
          className={`${field} mt-1`}
        >
          {accounts.map((account) => (
            <option key={account.email} value={account.email}>
              {account.email} · {account.roles.join(', ')}
            </option>
          ))}
        </select>
      </label>
      {roles.length > 1 && (
        <label className="block text-sm">
          <span className="font-semibold">{t.role}</span>
          <select value={role} onChange={(event) => setRole(event.target.value)} className={`${field} mt-1`}>
            <option value="">—</option>
            {roles.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <button type="button" onClick={signIn} disabled={busy} className="min-h-11 w-full rounded-lg border border-border bg-card px-5 text-sm font-semibold hover:bg-muted disabled:opacity-60">
        {t.go}
      </button>
    </section>
  )
}
