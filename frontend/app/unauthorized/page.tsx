'use client'

import { useState, useSyncExternalStore } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import Link from 'next/link'
import { ROLE_LABELS } from '@/components/auth/role-switcher'
import { toast } from '@/components/ui/toast'
import { useAuth } from '@/lib/auth-context'
import { useLanguage } from '@/lib/language-context'
import { canAccessRoute, homeRouteForRole, safeRedirect, type AppRole } from '@/lib/rbac'

// Wording from docs/ui-guide.html, "403 ไม่มีสิทธิ์".
const TEXT = {
  th: {
    title: 'ไม่มีสิทธิ์เข้าถึง',
    body: 'บัญชีนี้ไม่มีสิทธิ์ใช้หน้านี้',
    home: 'กลับหน้าหลัก',
    switchTo: (role: string) => `สลับเป็น ${role}`,
    failed: 'สลับบทบาทไม่สำเร็จ ลองใหม่อีกครั้ง',
  },
  en: {
    title: 'No access',
    body: 'This account cannot use this page',
    home: 'Back to home',
    switchTo: (role: string) => `Switch to ${role}`,
    failed: 'Could not switch role. Please try again',
  },
}

// ProtectedRoute sends the page the person tried to open in ?from=
const subscribe = (onChange: () => void) => {
  window.addEventListener('popstate', onChange)
  return () => window.removeEventListener('popstate', onChange)
}
const fromInUrl = () => new URLSearchParams(window.location.search).get('from')
const noFrom = () => null

export default function UnauthorizedPage() {
  const { user, isAuthenticated, switchRole } = useAuth()
  const from = useSyncExternalStore(subscribe, fromInUrl, noFrom)
  const [switching, setSwitching] = useState(false)
  const { language } = useLanguage()
  const reduceMotion = useReducedMotion()
  const homeRoute = isAuthenticated ? homeRouteForRole(user?.role) : '/login'
  const text = TEXT[language]
  // Another role this account holds that may open the page that was refused (R12 role switcher).
  const otherRoles: AppRole[] = (user?.roles ?? []).filter(
    (role) => role !== user?.role && (from === null || canAccessRoute(role, from.split('?')[0]))
  )

  const change = async (role: AppRole) => {
    setSwitching(true)
    try {
      const active = await switchRole(role)
      window.location.assign(safeRedirect(from, active))
    } catch {
      setSwitching(false)
      toast.error(text.failed)
    }
  }

  return (
    <motion.main
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reduceMotion ? 0 : 0.25 }}
      className="flex min-h-screen items-center justify-center bg-surface px-5 py-10 text-foreground"
    >
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.25 }}
        className="w-full max-w-sm rounded-[14px] border border-border bg-card p-4 text-center"
      >
        <div className="font-display text-[44px] font-bold leading-none text-primary-text">403</div>
        <h1 className="mt-2 text-base font-semibold text-foreground">{text.title}</h1>
        <p className="mb-3 mt-1 text-sm text-muted-foreground">{text.body}</p>

        <div className="flex flex-wrap justify-center gap-2">
          <Link
            href={homeRoute}
            className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-border px-3.5 text-sm font-semibold text-foreground transition-[background-color] duration-150 hover:bg-muted"
          >
            {text.home}
          </Link>
          {otherRoles.map((role) => (
            <button
              key={role}
              type="button"
              disabled={switching}
              onClick={() => void change(role)}
              className="inline-flex min-h-11 items-center justify-center rounded-[10px] bg-primary px-3.5 text-sm font-semibold text-primary-foreground transition-opacity duration-150 hover:opacity-90 disabled:opacity-60"
            >
              {text.switchTo(ROLE_LABELS[role][language])}
            </button>
          ))}
        </div>
      </motion.div>
    </motion.main>
  )
}
