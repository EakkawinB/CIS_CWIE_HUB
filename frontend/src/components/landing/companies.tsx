'use client'

import Image from 'next/image'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { Building, Building2 } from 'lucide-react'
import { EmptyState } from '@/components/feedback/states'
import type { LandingData } from '@/lib/public-api'
import { cn } from '@/lib/utils'
import { LoadError, Skeletons, type Landing } from './data'
import { Reveal, Section, useLandingCopy } from './shared'
import { useStill } from './use-still'

type Company = LandingData['companies'][number]

// docs/ui-guide.html .mq-t span: a glass chip. The width cap follows the viewport, not the
// strip, so a very long name wraps on a small phone without changing what measure() sees.
function Logo({ company }: { company: Company }) {
  return (
    <span className="flex h-full max-w-[calc(100vw-2rem)] items-center gap-2 rounded-[12px] border border-[var(--glass-border)] bg-[var(--glass)] px-[18px] py-3 font-semibold text-muted-foreground [overflow-wrap:anywhere]">
      {company.logo_url ? (
        <Image src={company.logo_url} alt={company.company_name} width={112} height={28} className="h-auto max-h-7 w-auto object-contain" />
      ) : (
        <>
          <Building className="size-4 shrink-0" strokeWidth={1.5} aria-hidden />
          {company.company_name}
        </>
      )}
    </span>
  )
}

/** docs/ui-guide.html motion layer: scrolling speeds the loop up (7x at most), then it eases back. */
function useScrollBoost(track: RefObject<HTMLDivElement | null>, moving: boolean) {
  useEffect(() => {
    if (!moving) return
    let lastY = window.scrollY
    let lastTime = performance.now()
    let velocity = 0
    let boost = 0
    let frame = 0
    const apply = () => {
      const animation = track.current?.getAnimations()[0]
      if (animation) animation.playbackRate = 1 + boost
    }
    const decay = () => {
      boost *= 0.92
      if (boost < 0.02) boost = 0
      apply()
      frame = boost ? requestAnimationFrame(decay) : 0
    }
    const scroll = () => {
      const now = performance.now()
      velocity = velocity * 0.5 + ((window.scrollY - lastY) / Math.max(16, now - lastTime)) * 0.5
      lastY = window.scrollY
      lastTime = now
      boost = Math.max(boost, Math.min(6, Math.abs(velocity) * 4))
      if (!frame) frame = requestAnimationFrame(decay)
    }
    window.addEventListener('scroll', scroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', scroll)
      cancelAnimationFrame(frame)
    }
  }, [track, moving])
}

/** Still while the chips fit (CLAUDE.md R13); a looping strip once they overflow. */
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
  const track = useRef<HTMLDivElement>(null)
  useScrollBoost(track, moving)

  return (
    <div
      data-marquee={moving ? 'moving' : 'static'}
      className={cn('overflow-hidden rounded-[14px]', moving && '[mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]')}
    >
      <div ref={track} className={cn('flex', moving && 'marquee w-max')}>
        <ul ref={measure} className={cn('flex shrink-0 gap-3', moving && 'pr-3', !moving && overflowing && 'w-full flex-wrap')}>
          {companies.map((company) => (
            <li key={company.company_id} className="shrink-0">
              <Logo company={company} />
            </li>
          ))}
        </ul>
        {/* A second copy closes the loop; it is decoration only. */}
        {moving && (
          <ul aria-hidden className="flex shrink-0 gap-3 pr-3">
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
      {landing.status === 'loading' && <Skeletons count={4} className="grid grid-cols-2 gap-3 lg:grid-cols-4" />}
      {landing.status === 'error' && <LoadError retry={retry} />}
      {landing.status === 'ready' && landing.data.companies.length === 0 && <EmptyState icon={Building2} message={t.companies.empty} />}
      {landing.status === 'ready' && landing.data.companies.length > 0 && <Reveal><Strip companies={landing.data.companies} /></Reveal>}
    </Section>
  )
}
