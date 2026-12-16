'use client'

import Link from 'next/link'
import { Fragment, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { LayoutDashboard, LogIn, UserPlus } from 'lucide-react'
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

/**
 * For headings. Thai has no spaces inside a phrase and the browser may end a line
 * inside the programme's name, so the name is kept whole and spaces break first.
 */
export function Phrases({ text }: { text: string }) {
  return text.split(' ').map((phrase, index) => (
    <Fragment key={index}>
      {index > 0 && ' '}
      <span className="inline-block">
        {phrase.split('สหกิจ').map((part, at) => (
          <Fragment key={at}>
            {at > 0 && <span className="whitespace-nowrap">สหกิจ</span>}
            {part}
          </Fragment>
        ))}
      </span>
    </Fragment>
  ))
}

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

/** `split` puts the heading beside the content on a desktop; `center` centres it over the content. */
export function Section({ id, title, lead, children, className, split = false, center = false }: { id: string; title: string; lead?: string; children: ReactNode; className?: string; split?: boolean; center?: boolean }) {
  return (
    <section id={id} className={cn('scroll-mt-20 px-4 py-16 sm:px-6 lg:py-20', className)}>
      <div className={cn('mx-auto max-w-6xl', split && 'lg:grid lg:grid-cols-[0.8fr_1.2fr] lg:items-start lg:gap-10')}>
        <Reveal className={cn(center && 'text-center')}>
          <h2 className="text-balance text-2xl font-bold sm:text-3xl">
            <Phrases text={title} />
          </h2>
          {lead && <p className={cn('mt-2 max-w-2xl text-muted-foreground', center && 'mx-auto max-w-[844px]')}>{lead}</p>}
        </Reveal>
        <div className={cn('mt-8', split && 'lg:mt-0')}>{children}</div>
      </div>
    </section>
  )
}

// docs/ui-guide.html .btn: radius 10, 15px/600, lifts 2px with a soft maroon shadow on hover.
const lift = 'transition-[transform,box-shadow,background-color,opacity] duration-200 motion-safe:hover:-translate-y-0.5 active:scale-[0.97]'
export const primaryButton = cn(
  'relative inline-flex min-h-11 items-center justify-center gap-1.5 overflow-hidden rounded-[10px] bg-primary px-4 text-[15px] font-semibold text-primary-foreground hover:shadow-[0_8px_20px_rgba(123,28,62,0.3)]',
  lift
)
export const outlineButton = cn(
  'landing-glass inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] border px-4 text-[15px] font-semibold hover:shadow-[0_8px_20px_rgba(123,28,62,0.18)]',
  lift
)

/** Sign in and Register, or one way back to the dashboard for a signed-in visitor. */
export function EntryLinks({ sweep = false, registerIcon = true, className }: { sweep?: boolean; registerIcon?: boolean; className?: string }) {
  const { t } = useLandingCopy()
  const { user, isAuthenticated } = useAuth()
  const primary = cn(primaryButton, sweep && 'light-sweep')

  return (
    <div className={cn('flex flex-wrap gap-2.5', className)}>
      {isAuthenticated && user ? (
        <Link href={homeRouteForRole(user.role)} className={primary}>
          <LayoutDashboard className="size-[18px]" aria-hidden />
          {t.nav.dashboard}
        </Link>
      ) : (
        <>
          <Link href="/login" className={primary}>
            <LogIn className="size-[18px]" aria-hidden />
            {t.nav.signIn}
          </Link>
          <Link href="/login?mode=register" className={outlineButton}>
            {registerIcon && <UserPlus className="size-[18px]" aria-hidden />}
            {t.nav.register}
          </Link>
        </>
      )}
    </div>
  )
}
