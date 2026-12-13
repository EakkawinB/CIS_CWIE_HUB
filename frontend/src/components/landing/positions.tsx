'use client'

import Link from 'next/link'
import { Briefcase, MapPin } from 'lucide-react'
import { EmptyState } from '@/components/feedback/states'
import { useAuth } from '@/lib/auth-context'
import { homeRouteForRole } from '@/lib/rbac'
import { LoadError, Skeletons, type Landing } from './data'
import { primaryButton, Reveal, Section, useLandingCopy } from './shared'

// "15 ม.ค. 2570" / "15 Jan 2027": th-TH counts in Buddhist years.
const formatDate = (isoDate: string, language: 'th' | 'en') =>
  new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${isoDate}T00:00:00Z`)
  )

export function Positions({ landing, retry }: { landing: Landing; retry: () => void }) {
  const { t, language } = useLandingCopy()
  const { user, isAuthenticated } = useAuth()
  const grid = 'grid gap-4 md:grid-cols-2 lg:grid-cols-3'

  return (
    <Section id="positions" title={t.positions.title} lead={t.positions.lead}>
      {landing.status === 'loading' && <Skeletons count={3} className={grid} />}
      {landing.status === 'error' && <LoadError retry={retry} />}
      {landing.status === 'ready' && landing.data.positions.length === 0 && <EmptyState icon={Briefcase} message={t.positions.empty} />}
      {landing.status === 'ready' && landing.data.positions.length > 0 && (
        <ul className={grid}>
          {landing.data.positions.map((position, index) => (
            <li key={position.position_id} className="min-w-0">
              <Reveal delay={index * 0.07} className="glass flex h-full flex-col gap-2 rounded-lg border p-5 [overflow-wrap:anywhere]">
                <p className="text-sm text-muted-foreground">{position.company_name}</p>
                <h3 className="font-semibold">{position.position_name}</h3>
                <p className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 text-sm text-muted-foreground">
                  {position.province && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3.5" aria-hidden />
                      {position.province}
                    </span>
                  )}
                  <span>
                    {position.application_deadline
                      ? `${t.positions.closes} ${formatDate(position.application_deadline, language)}`
                      : t.positions.noDeadline}
                  </span>
                </p>
              </Reveal>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-6 flex justify-center">
        <Link href={isAuthenticated && user ? homeRouteForRole(user.role) : '/login'} className={primaryButton}>
          {isAuthenticated ? t.nav.dashboard : t.nav.signIn}
        </Link>
      </div>
    </Section>
  )
}
