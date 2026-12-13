'use client'

import Image from 'next/image'
import { useCallback, useState } from 'react'
import { Building2 } from 'lucide-react'
import { EmptyState } from '@/components/feedback/states'
import type { LandingData } from '@/lib/public-api'
import { cn } from '@/lib/utils'
import { LoadError, Skeletons, type Landing } from './data'
import { Section, useLandingCopy } from './shared'
import { useStill } from './use-still'

type Company = LandingData['companies'][number]

function Logo({ company }: { company: Company }) {
  return (
    <span className="flex h-16 max-w-[16rem] items-center justify-center rounded-lg border border-border bg-card px-5 text-center text-sm font-semibold [overflow-wrap:anywhere]">
      {company.logo_url ? (
        <Image src={company.logo_url} alt={company.company_name} width={140} height={48} className="max-h-12 w-auto object-contain" />
      ) : (
        company.company_name
      )}
    </span>
  )
}

/** Still and centred while the logos fit; a looping strip once they overflow. */
function Strip({ companies }: { companies: Company[] }) {
  const still = useStill()
  const [overflowing, setOverflowing] = useState(false)

  // Would the logos fit on one line? Adding up the items gives the same answer
  // whether or not the row is currently wrapped, so the layout cannot oscillate.
  const measure = useCallback((row: HTMLUListElement | null) => {
    if (!row?.parentElement) return
    const box = row.parentElement.parentElement!
    const fits = () => {
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0
      const items = Array.from(row.children) as HTMLElement[]
      const needed = items.reduce((width, item) => width + item.offsetWidth, gap * (items.length - 1))
      return needed <= box.clientWidth + 1
    }
    const observer = new ResizeObserver(() => setOverflowing(!fits()))
    observer.observe(box)
    observer.observe(row)
    return () => observer.disconnect()
  }, [])

  const moving = overflowing && !still

  return (
    <div data-marquee={moving ? 'moving' : 'static'} className="overflow-hidden">
      <div className={cn('flex', moving ? 'marquee w-max' : 'justify-center')}>
        <ul ref={measure} className={cn('flex shrink-0 gap-4 pr-4', !moving && overflowing && 'w-full flex-wrap justify-center pr-0')}>
          {companies.map((company) => (
            <li key={company.company_id} className="shrink-0">
              <Logo company={company} />
            </li>
          ))}
        </ul>
        {/* A second copy closes the loop; it is decoration only. */}
        {moving && (
          <ul aria-hidden className="flex shrink-0 gap-4 pr-4">
            {companies.map((company) => (
              <li key={company.company_id}>
                <Logo company={company} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export function Companies({ landing, retry }: { landing: Landing; retry: () => void }) {
  const { t } = useLandingCopy()

  return (
    <Section id="companies" title={t.companies.title}>
      {landing.status === 'loading' && <Skeletons count={4} className="grid grid-cols-2 gap-4 lg:grid-cols-4" />}
      {landing.status === 'error' && <LoadError retry={retry} />}
      {landing.status === 'ready' && landing.data.companies.length === 0 && <EmptyState icon={Building2} message={t.companies.empty} />}
      {landing.status === 'ready' && landing.data.companies.length > 0 && <Strip companies={landing.data.companies} />}
    </Section>
  )
}
