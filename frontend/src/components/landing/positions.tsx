'use client'

import { Briefcase, MapPin } from 'lucide-react'
import { EmptyState } from '@/components/feedback/states'
import { LoadError, Skeletons, type Landing } from './data'
import { Reveal, Section, useLandingCopy } from './shared'

// "15 ม.ค. 2570" / "15 Jan 2027": th-TH counts in Buddhist years.
const formatDate = (isoDate: string, language: 'th' | 'en') =>
  new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${isoDate}T00:00:00Z`)
  )

export function Positions({ landing, retry }: { landing: Landing; retry: () => void }) {
  const { t, language } = useLandingCopy()
  // docs/ui-guide.html .g4: as many 180px columns as fit, stretched to fill the row.
  const grid = 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))] gap-3'

  return (
    <Section id="positions" title={t.positions.title} lead={t.positions.lead}>
      {landing.status === 'loading' && <Skeletons count={3} className={grid} />}
      {landing.status === 'error' && <LoadError retry={retry} />}
      {landing.status === 'ready' && landing.data.positions.length === 0 && <EmptyState icon={Briefcase} message={t.positions.empty} />}
      {landing.status === 'ready' && landing.data.positions.length > 0 && (
        <ul className={grid}>
          {landing.data.positions.map((position, index) => (
            <li key={position.position_id} className="min-w-0">
              <Reveal delay={index * 0.07} className="h-full">
                <div className="landing-glass ring-card h-full rounded-[16px] border p-4 [overflow-wrap:anywhere]">
                  <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
                    <Briefcase className="size-4 shrink-0" strokeWidth={1.5} aria-hidden />
                    {position.company_name}
                  </p>
                  <h3 className="mb-1 mt-1.5 font-bold">{position.position_name}</h3>
                  <p className="flex flex-wrap gap-3 text-[13px] text-muted-foreground">
                    {position.province && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3.5 shrink-0" strokeWidth={1.5} aria-hidden />
                        {position.province}
                      </span>
                    )}
                    <span>
                      {position.application_deadline
                        ? `${t.positions.closes} ${formatDate(position.application_deadline, language)}`
                        : t.positions.noDeadline}
                    </span>
                  </p>
                </div>
              </Reveal>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}
