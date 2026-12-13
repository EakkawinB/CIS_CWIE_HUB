'use client'

import { useEffect, useState } from 'react'
import { Briefcase, Building2, Check, GraduationCap } from 'lucide-react'
import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'

const SLOW_AFTER_MS = 5000

const TEXT = {
  th: { loading: 'กำลังโหลด…', slow: 'ใช้เวลานานกว่าปกติ', retry: 'ลองใหม่' },
  en: { loading: 'Loading…', slow: 'This is taking longer than usual', retry: 'Try again' },
}

const tile = 'grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary-text'

/**
 * The CWIE loader from docs/ui-guide.md: a briefcase travels from campus to
 * company. `step` is the thing the system is really doing right now.
 */
export function BrandLoader({ step, done = false }: { step?: string; done?: boolean }) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    if (done) return
    const timer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [done])

  return (
    <div className="brand-loader grid min-h-dvh place-items-center bg-background px-4 text-foreground">
      {!done && <div aria-hidden className="brand-loader-bar fixed inset-x-0 top-0 h-0.5 bg-primary" />}
      <div className="flex flex-col items-center gap-5 text-center">
        <div className="relative flex h-14 w-[min(270px,calc(100vw-2rem))] items-center justify-between" aria-hidden>
          {done ? (
            <div className="mx-auto flex flex-col items-center">
              <span className="brand-loader-done grid size-14 place-items-center rounded-2xl bg-success/15 text-success">
                <Building2 className="size-7" strokeWidth={1.5} />
              </span>
              <Check className="brand-loader-done -mt-3 size-6 rounded-full bg-success p-1 text-background" />
            </div>
          ) : (
            <>
              <span className={tile}>
                <GraduationCap className="size-7" strokeWidth={1.5} />
              </span>
              <span className="absolute inset-x-16 top-1/2 h-px bg-border" />
              <span className="absolute inset-x-16 top-1/2">
                <span className="brand-loader-case absolute -top-3">
                  <Briefcase className="size-6 text-primary-text" strokeWidth={1.5} />
                </span>
              </span>
              <span className={tile}>
                <Building2 className="size-7" strokeWidth={1.5} />
              </span>
            </>
          )}
        </div>
        <p role="status" aria-live="polite" className={cn('text-sm text-muted-foreground', slow && 'font-medium text-foreground')}>
          {slow && !done ? t.slow : (step ?? t.loading)}
        </p>
        {slow && !done && (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-11 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-muted"
          >
            {t.retry}
          </button>
        )}
      </div>
    </div>
  )
}
