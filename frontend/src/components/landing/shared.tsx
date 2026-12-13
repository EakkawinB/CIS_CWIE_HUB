'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { useAuth } from '@/lib/auth-context'
import { useLanguage } from '@/lib/language-context'
import { landingCopy } from '@/lib/copy/landing'
import { homeRouteForRole } from '@/lib/rbac'
import { cn } from '@/lib/utils'

export function useLandingCopy() {
  const { language } = useLanguage()
  return { t: landingCopy[language], language }
}

export const EASE = [0.2, 0.7, 0.2, 1] as const

/** Fades a block up once, when it scrolls into view. MotionConfig drops the movement under reduced motion. */
export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.32, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  )
}

export function Section({ id, title, lead, children, className }: { id: string; title: string; lead?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={cn('scroll-mt-20 px-4 py-16 sm:px-6 lg:py-20', className)}>
      <div className="mx-auto max-w-6xl">
        <Reveal>
          <h2 className="text-balance text-2xl font-bold sm:text-3xl">{title}</h2>
          {lead && <p className="mt-2 max-w-2xl text-muted-foreground">{lead}</p>}
        </Reveal>
        <div className="mt-8">{children}</div>
      </div>
    </section>
  )
}

export const primaryButton =
  'relative inline-flex min-h-11 items-center justify-center overflow-hidden rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90'
export const outlineButton =
  'inline-flex min-h-11 items-center justify-center rounded-lg border border-border bg-card/70 px-5 text-sm font-semibold transition-colors hover:bg-muted'

/** Sign in and Register, or one way back to the dashboard for a signed-in visitor. */
export function EntryLinks({ sweep = false, className }: { sweep?: boolean; className?: string }) {
  const { t } = useLandingCopy()
  const { user, isAuthenticated } = useAuth()
  const primary = cn(primaryButton, sweep && 'light-sweep')

  return (
    <div className={cn('flex flex-col gap-3 sm:flex-row sm:flex-wrap', className)}>
      {isAuthenticated && user ? (
        <Link href={homeRouteForRole(user.role)} className={primary}>
          {t.nav.dashboard}
        </Link>
      ) : (
        <>
          <Link href="/login" className={primary}>
            {t.nav.signIn}
          </Link>
          <Link href="/login?mode=register" className={outlineButton}>
            {t.nav.register}
          </Link>
        </>
      )}
    </div>
  )
}
