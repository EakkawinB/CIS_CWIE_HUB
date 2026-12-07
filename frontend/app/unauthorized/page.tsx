'use client'

import { motion, useReducedMotion } from 'motion/react'
import Link from 'next/link'
import { ArrowLeft, Shield } from 'lucide-react'
import { useAuth } from '@/lib/auth-context'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'
import { homeRouteForRole } from '@/lib/rbac'

export default function UnauthorizedPage() {
  const { user, isAuthenticated } = useAuth()
  const { language } = useLanguage()
  const t = getTranslation(language)
  const reduceMotion = useReducedMotion()
  const homeRoute = isAuthenticated ? homeRouteForRole(user?.role) : '/login'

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
        className="w-full max-w-md rounded-2xl border border-border bg-card p-7 text-center shadow-lg md:p-9"
      >
        <div className="mx-auto grid size-14 place-items-center rounded-xl bg-destructive/10 text-destructive">
          <Shield className="size-7" />
        </div>

        <h1 className="mt-5 font-display text-2xl font-bold text-foreground">
          {t.authBoundary.unauthorizedTitle}
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {t.authBoundary.unauthorizedDescription}
        </p>

        <div className="mt-6 grid gap-3">
          <Link
            href={homeRoute}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            <ArrowLeft className="size-4" />
            {t.authBoundary.backToDashboard}
          </Link>
          <Link
            href="/"
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold text-foreground transition hover:bg-muted"
          >
            <ArrowLeft className="size-4" />
            {t.authBoundary.backToHome}
          </Link>
        </div>

        <p className="mt-6 text-xs leading-5 text-muted-foreground">
          {t.authBoundary.administratorHelp}
        </p>
      </motion.div>
    </motion.main>
  )
}
