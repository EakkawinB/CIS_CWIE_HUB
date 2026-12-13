'use client'

import { CircleCheck, CircleDashed, Clock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useLandingCopy } from './shared'

const STATE = {
  waiting: { Icon: Clock, tone: 'text-warning' },
  done: { Icon: CircleCheck, tone: 'text-success' },
  closed: { Icon: CircleDashed, tone: 'text-muted-foreground' },
} as const

/** A picture of the student's home screen. Every value in it is sample data. */
export function PreviewCard() {
  const { t } = useLandingCopy()
  const p = t.preview

  return (
    <div data-preview-card role="img" aria-label={p.label} className="preview-float mx-auto max-w-md text-left">
      <div className="glass rounded-2xl border p-5 shadow-xl">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-lg font-bold">{p.title}</p>
          <p className="text-xs text-muted-foreground">{p.term}</p>
        </div>
        <p className="mt-3 text-sm font-semibold">{p.step}</p>
        <div className="mt-2 grid grid-cols-6 gap-1">
          {Array.from({ length: 6 }, (_, index) => (
            <span key={index} className={cn('h-1.5 rounded-full', index < 4 ? 'bg-primary' : 'bg-border')} />
          ))}
        </div>
        <ul className="mt-4 space-y-2">
          {p.rows.map((row) => {
            const { Icon, tone } = STATE[row.state]
            return (
              <li key={row.title} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{row.title}</span>
                  <span className="block text-xs text-muted-foreground">{row.note}</span>
                </span>
                <span className={cn('flex shrink-0 items-center gap-1 text-xs font-semibold', tone)}>
                  <Icon className="size-3.5" aria-hidden />
                  {row.badge}
                </span>
              </li>
            )
          })}
        </ul>
      </div>
      {/* Overlaps only the card's padding, so it never covers a row. */}
      <p className="relative -ml-4 -mt-3 flex w-fit items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold shadow-lg">
        <CircleCheck className="size-4 text-success" aria-hidden />
        {p.note}
      </p>
    </div>
  )
}
