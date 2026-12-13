'use client'

import { useState } from 'react'
import { CircleCheck, CircleX } from 'lucide-react'
import type { LandingData } from '@/lib/public-api'
import { cn } from '@/lib/utils'
import { LoadError, Skeletons, type Landing } from './data'
import { Section, useLandingCopy } from './shared'

const field = 'mt-1 min-h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** Compares on the device; nothing typed here leaves the browser. */
function Checker({ rules }: { rules: LandingData['eligibility'] }) {
  const { t } = useLandingCopy()
  const e = t.eligibility
  const [gpax, setGpax] = useState('')
  const [credits, setCredits] = useState('')
  const { min_gpax: minGpax, min_earned_credits: minCredits } = rules

  if (minGpax === null && minCredits === null) {
    return <p className="glass rounded-lg border p-5 text-center text-muted-foreground">{e.unsetBoth}</p>
  }

  const answered = (minGpax === null || gpax !== '') && (minCredits === null || credits !== '')
  const passed = (minGpax === null || Number(gpax) >= minGpax) && (minCredits === null || Number(credits) >= minCredits)
  const applied = [minGpax === null ? null : e.gpaxRule(minGpax.toFixed(2)), minCredits === null ? null : e.creditsRule(minCredits)]
    .filter(Boolean)
    .join(e.and)

  return (
    <div className="glass mx-auto max-w-xl rounded-lg border p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="check-gpax" className="text-sm font-semibold">
            {e.gpax}
          </label>
          <input id="check-gpax" type="number" inputMode="decimal" min={0} max={4} step={0.01} value={gpax} onChange={(event) => setGpax(event.target.value)} disabled={minGpax === null} className={field} />
          {minGpax === null && <p className="mt-1 text-xs text-muted-foreground">{e.unsetGpax}</p>}
        </div>
        <div>
          <label htmlFor="check-credits" className="text-sm font-semibold">
            {e.credits}
          </label>
          <input id="check-credits" type="number" inputMode="numeric" min={0} step={1} value={credits} onChange={(event) => setCredits(event.target.value)} disabled={minCredits === null} className={field} />
          {minCredits === null && <p className="mt-1 text-xs text-muted-foreground">{e.unsetCredits}</p>}
        </div>
      </div>
      {answered && (
        <p role="status" className={cn('mt-4 flex items-start gap-2 text-sm font-semibold', passed ? 'text-success' : 'text-destructive')}>
          {passed ? <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> : <CircleX className="mt-0.5 size-4 shrink-0" aria-hidden />}
          <span>
            {passed ? e.pass : e.fail} ({applied})
          </span>
        </p>
      )}
    </div>
  )
}

export function Eligibility({ landing, retry }: { landing: Landing; retry: () => void }) {
  const { t } = useLandingCopy()

  return (
    <Section id="eligibility" title={t.eligibility.title} lead={t.eligibility.lead}>
      {landing.status === 'loading' && <Skeletons count={1} className="mx-auto max-w-xl" />}
      {landing.status === 'error' && <LoadError retry={retry} />}
      {landing.status === 'ready' && <Checker rules={landing.data.eligibility} />}
    </Section>
  )
}
