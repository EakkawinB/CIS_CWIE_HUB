'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { LanguageSwitcher } from '@/components/language-switcher'
import { ProtectedRoute } from '@/components/protected-route'
import { ROLE_LABELS } from '@/components/auth/role-switcher'
import { ThemeProvider } from '@/components/theme-provider'
import { toast } from '@/components/ui/toast'
import { profileApi } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { useLanguage } from '@/lib/language-context'
import { homeRouteForRole } from '@/lib/rbac'

const TEXT = {
  th: {
    back: 'กลับ',
    title: 'โปรไฟล์ของฉัน',
    email: 'อีเมล',
    roles: 'บทบาท',
    contact: 'ช่องทางติดต่อ',
    phone: 'เบอร์โทร (ไม่บังคับ)',
    hint: 'เห็นได้เฉพาะอาจารย์ที่ปรึกษา พี่เลี้ยง และเจ้าหน้าที่ภาควิชา ใช้นัดนิเทศ',
    save: 'บันทึก',
    saving: 'กำลังบันทึก…',
    saved: 'บันทึกเบอร์โทรแล้ว',
    invalid: 'เบอร์โทรต้องเป็นตัวเลข 8–15 หลัก (ใส่ + นำหน้า เว้นวรรค วงเล็บ หรือ - ได้)',
    failed: 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง',
    loadFailed: 'โหลดข้อมูลไม่สำเร็จ',
  },
  en: {
    back: 'Back',
    title: 'My profile',
    email: 'Email',
    roles: 'Roles',
    contact: 'Contact',
    phone: 'Phone (optional)',
    hint: 'Only your advisor, mentor and department staff see it, for scheduling visits',
    save: 'Save',
    saving: 'Saving…',
    saved: 'Phone number saved',
    invalid: 'The number must be 8–15 digits (a leading +, spaces, brackets and - are allowed)',
    failed: 'Could not save. Please try again',
    loadFailed: 'Could not load your data',
  },
}

// Same rule as the backend (phone_service.normalize_phone): checked here only to answer before the round trip.
const looksLikePhone = (value: string) => {
  const digits = value.replace(/[\s()-]/g, '').replace(/^\+/, '')
  return /^\d{8,15}$/.test(digits) && /^\+?[\d\s()-]+$/.test(value)
}

function ProfileBody() {
  const { user } = useAuth()
  const { language } = useLanguage()
  const t = TEXT[language]
  const [phone, setPhone] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    profileApi
      .get()
      .then((profile) => {
        if (cancelled) return
        setPhone(profile.phone ?? '')
        setLoaded(true)
      })
      .catch(() => !cancelled && setLoadFailed(true))
    return () => {
      cancelled = true
    }
  }, [])

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (saving) return
    const value = phone.trim()
    if (value && !looksLikePhone(value)) {
      setError(t.invalid)
      return
    }
    setSaving(true)
    setError(null)
    try {
      const profile = await profileApi.savePhone(value || null)
      setPhone(profile.phone ?? '')
      toast.success(t.saved)
    } catch {
      setError(t.failed)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-dvh bg-surface text-foreground">
      <header className="flex items-center justify-between gap-2 border-b border-border bg-card px-4 py-2 sm:px-6">
        <Link href={homeRouteForRole(user?.role)} className="flex min-h-11 items-center gap-2 text-sm font-semibold">
          <ArrowLeft className="size-4" aria-hidden />
          {t.back}
        </Link>
        <LanguageSwitcher />
      </header>
      <main className="mx-auto w-full max-w-xl space-y-4 px-4 py-8">
        <h1 className="text-2xl font-bold">{t.title}</h1>
        <section className="space-y-3 rounded-2xl border border-border bg-card p-5">
          <dl className="grid gap-3 text-sm sm:grid-cols-[8rem_1fr]">
            <dt className="text-muted-foreground">{t.email}</dt>
            <dd className="break-all font-medium">{user?.email}</dd>
            <dt className="text-muted-foreground">{t.roles}</dt>
            <dd className="font-medium">{user?.roles.map((role) => ROLE_LABELS[role][language]).join(' · ')}</dd>
          </dl>
        </section>
        <form onSubmit={save} className="space-y-3 rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold">{t.contact}</h2>
          {loadFailed ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {t.loadFailed}
            </p>
          ) : (
            <>
              <div>
                <label htmlFor="profile-phone" className="text-sm font-semibold">
                  {t.phone}
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  maxLength={50}
                  value={phone}
                  disabled={!loaded}
                  onChange={(event) => setPhone(event.target.value)}
                  aria-describedby="profile-phone-hint"
                  className="mt-1 min-h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                />
                <p id="profile-phone-hint" className="mt-1 text-xs text-muted-foreground">
                  {t.hint}
                </p>
              </div>
              {error && (
                <p role="alert" className="text-sm font-medium text-destructive">
                  {error}
                </p>
              )}
              <button type="submit" disabled={!loaded || saving} className="min-h-11 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60">
                {saving ? t.saving : t.save}
              </button>
            </>
          )}
        </form>
      </main>
    </div>
  )
}

export default function ProfilePage() {
  return (
    <ThemeProvider>
      <ProtectedRoute>
        <ProfileBody />
      </ProtectedRoute>
    </ThemeProvider>
  )
}
