'use client'

import Link from 'next/link'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'

export function Hero() {
  const { language } = useLanguage()
  const t = getTranslation(language)

  return (
    <section className="pt-32 pb-20 md:pt-40 md:pb-28">
      <div className="mx-auto grid max-w-7xl items-start gap-14 px-5 lg:grid-cols-[1.1fr_.9fr] lg:gap-20 lg:px-8">
        <div>
          <h1 className="text-balance font-display text-4xl font-bold leading-tight tracking-tight md:text-6xl">
            {t.hero.title}
          </h1>
          <p className="mt-5 max-w-xl text-pretty text-lg font-medium text-foreground/80">
            {t.hero.subtitle}
          </p>
          <p className="mt-3 max-w-md text-pretty leading-relaxed text-muted-foreground">
            {t.hero.description}
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-90"
            >
              {t.hero.signIn}
            </Link>
            <Link
              href="/login?mode=register"
              className="rounded-lg border border-border bg-background px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-surface"
            >
              {t.nav.register}
            </Link>
          </div>
        </div>

        {/* How a student gets in: the same order the system enforces */}
        <div className="border-t-2 border-primary pt-6">
          <h2 className="font-display text-xl font-bold">{t.hero.startTitle}</h2>
          <ol className="mt-4 divide-y divide-border">
            {t.hero.startSteps.map((step, index) => (
              <li key={step.title} className="flex gap-4 py-4">
                <span className="w-6 shrink-0 font-display text-lg font-bold tabular-nums text-primary">
                  {index + 1}
                </span>
                <div>
                  <p className="font-semibold">{step.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
