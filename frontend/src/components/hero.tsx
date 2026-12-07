'use client'

import Link from 'next/link'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowRight, CheckCircle2, FileText, ShieldCheck, Users } from 'lucide-react'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'

export function Hero() {
  const { language } = useLanguage()
  const t = getTranslation(language)

  const criteria = [t.hero.chipGpax, t.hero.chipTranscript, t.hero.chipSingle]
  const shouldReduceMotion = useReducedMotion()

  return (
    <section className="overflow-hidden pt-28 pb-20 md:pt-40 md:pb-32 lg:pb-28">
      <div className="mx-auto grid max-w-7xl items-start gap-12 px-5 lg:grid-cols-2 lg:gap-14 lg:px-8">
        <div>
          <motion.span
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.5 }}
            className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-1.5 text-xs font-semibold text-primary"
          >
            <span className="size-1.5 rounded-full bg-secondary" /> {t.hero.badge}
          </motion.span>
          <motion.h1
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.6, delay: shouldReduceMotion ? 0 : 0.05 }}
            className="mt-6 text-balance font-display text-4xl font-bold leading-tight tracking-tight md:text-6xl"
          >
            {t.hero.title}{' '}
            <span className="inline-block text-primary">{t.hero.titleHighlight}</span>
          </motion.h1>
          <motion.p
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.6, delay: shouldReduceMotion ? 0 : 0.15 }}
            className="mt-4 min-h-[3.5rem] text-pretty text-lg font-medium text-foreground/80"
          >
            {t.hero.subtitle}
          </motion.p>
          <motion.p
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.6, delay: shouldReduceMotion ? 0 : 0.25 }}
            className="mt-4 min-h-[3.25rem] max-w-md text-pretty leading-relaxed text-muted-foreground"
          >
            {t.hero.description}
          </motion.p>
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.6, delay: shouldReduceMotion ? 0 : 0.35 }}
            className="mt-8 flex flex-wrap gap-3"
          >
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-90"
            >
              {t.hero.getStarted} <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/login?mode=register"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-surface"
            >
              {t.nav.register}
            </Link>
            <a
              href="#why"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-surface"
            >
              {t.hero.learnMore}
            </a>
          </motion.div>

          {/* Criteria ribbon: the requirement a student needs before applying */}
          <motion.ul
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.6, delay: shouldReduceMotion ? 0 : 0.45 }}
            className="mt-7 flex min-h-[4.25rem] flex-wrap content-start items-start gap-2"
          >
            {criteria.map((item) => (
              <li
                key={item}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground/80"
              >
                <ShieldCheck className="size-3.5 text-primary" />
                {item}
              </li>
            ))}
          </motion.ul>
        </div>

        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.7, delay: shouldReduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="relative mt-4 lg:mt-0"
        >
          <motion.div className="rounded-3xl border border-border bg-background p-5">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <span className="size-2.5 rounded-full bg-secondary" /> {t.dashboard.title}
              </div>
              <span className="text-xs text-muted-foreground">Term 2 / 2026</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {[
                { icon: FileText, label: t.dashboard.documents, value: '12 / 14' },
                { icon: Users, label: t.dashboard.matched, value: '86%' },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl bg-surface p-4">
                  <s.icon className="size-5 text-primary" />
                  <p className="mt-3 text-2xl font-bold">{s.value}</p>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 space-y-2">
              {[t.dashboard.profileComplete, t.dashboard.resumeApproved, t.dashboard.interviewScheduled].map((txt) => (
                <div key={txt} className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm">
                  <CheckCircle2 className="size-4 text-primary" /> {txt}
                </div>
              ))}
            </div>
          </motion.div>
          <motion.div className="absolute -bottom-16 right-0 hidden w-48 rounded-2xl border border-border bg-background p-4 md:block">
            <p className="text-2xl font-bold text-primary">100%</p>
            <p className="text-xs text-muted-foreground">{t.dashboard.paperlessWorkflow}</p>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}
