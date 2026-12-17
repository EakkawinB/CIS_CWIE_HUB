'use client'

import { Briefcase, FileText, KeyRound, Mic, PenLine, type LucideIcon } from 'lucide-react'
import { TiltCard } from './pointer-effects'
import { useLandingCopy } from './shared'

const ICONS: Record<'apply' | 'documents' | 'diary' | 'exam', LucideIcon> = {
  apply: Briefcase,
  documents: FileText,
  diary: PenLine,
  exam: Mic,
}

/** "What is CWIE Hub?" card beside the hero title (docs/ui-guide.html .hp-card). Plain text only, no sample data. */
export function PreviewCard() {
  const { t } = useLandingCopy()
  const a = t.about

  return (
    <div className="preview-float">
      <TiltCard
        amp={7}
        data-preview-card
        role="img"
        aria-label={a.label}
        className="landing-glass mx-auto w-full rounded-[20px] border p-5 text-left shadow-[0_24px_60px_-24px_rgba(123,28,62,0.35)] backdrop-blur-[18px]"
      >
        <div className="flex items-center justify-between gap-2">
          <strong className="text-base">{a.title}</strong>
          <span className="rounded-full bg-primary-soft px-[9px] py-[3px] text-xs font-semibold text-primary-text">{a.term}</span>
        </div>
        <p className="mb-3.5 mt-1.5 text-sm leading-normal text-muted-foreground">{a.sub}</p>
        <ul className="grid grid-cols-2 gap-2">
          {a.items.map((item, index) => {
            const Icon = ICONS[item.icon]
            return (
              <li key={item.title} style={{ '--i': index } as React.CSSProperties} className="landing-rise-row grid content-start gap-1.5 rounded-[14px] border border-border bg-card p-3">
                <span className="grid size-[34px] place-items-center rounded-[10px] bg-primary-soft text-primary-text">
                  <Icon className="size-[17px]" aria-hidden />
                </span>
                <b className="text-sm font-semibold leading-snug">{item.title}</b>
                <small className="text-xs leading-snug text-muted-foreground">{item.body}</small>
              </li>
            )
          })}
        </ul>
        <p className="mt-3 flex items-center gap-2 rounded-[12px] bg-primary-soft px-3 py-2.5 text-[13px] font-semibold text-primary-text">
          <KeyRound className="size-4 shrink-0" aria-hidden />
          {a.footer}
        </p>
      </TiltCard>
    </div>
  )
}
