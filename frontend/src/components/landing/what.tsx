'use client'

import { useEffect, useRef, type CSSProperties } from 'react'
import { Briefcase, FileText, KeyRound, Mic, PenLine, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Phrases, sectionHeading, useLandingCopy } from './shared'
import { useStill } from './use-still'

const ICONS: Record<'apply' | 'documents' | 'diary' | 'exam', LucideIcon> = {
  apply: Briefcase,
  documents: FileText,
  diary: PenLine,
  exam: Mic,
}

/**
 * Slides every `[data-slide]` piece in from its own side each time it comes into view,
 * scrolling down or up (guide #hero-term-js). Without this, or under reduced motion,
 * the pieces simply stand there.
 */
function useSideSlides() {
  const section = useRef<HTMLElement>(null)
  const still = useStill()

  useEffect(() => {
    const node = section.current
    if (!node || still || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const sideOf = (element: Element) => {
      const box = element.getBoundingClientRect()
      return box.top + box.height / 2 < window.innerHeight / 2 ? 'top' : 'bottom'
    }
    // The piece moves and tilts, so what is watched is its wrapper, which stays put.
    const watch = new IntersectionObserver(
      (entries) =>
        entries.forEach(({ target, isIntersecting }) => {
          const piece = target.firstElementChild as HTMLElement
          if (isIntersecting) {
            piece.dataset.in = ''
          } else {
            delete piece.dataset.in
            piece.dataset.from = sideOf(target)
          }
        }),
      { rootMargin: '-6% 0px -6% 0px' }
    )
    node.querySelectorAll<HTMLElement>('[data-slide]').forEach((piece) => {
      const wrapper = piece.parentElement!
      piece.dataset.from = sideOf(wrapper)
      watch.observe(wrapper)
    })
    node.dataset.moving = ''
    return () => {
      watch.disconnect()
      delete node.dataset.moving
    }
  }, [still])

  return section
}

/** "What is CIS CWIE Hub?" right after the hero (docs/ui-guide.html #lp-what). A list, not a card grid. */
export function What() {
  const { t } = useLandingCopy()
  const a = t.about
  const section = useSideSlides()

  // Pieces are counted as they are written: odd ones come from the other side, 70ms apart.
  let count = 0
  const slide = (className?: string) => {
    const order = count++
    return {
      'data-slide': true,
      className: cn('lw-slide', order % 2 === 1 && 'lw-odd', className),
      style: { '--si': Math.min(order, 8) } as CSSProperties,
    }
  }
  const eyebrow = 'mb-1.5 text-[13px] font-semibold text-primary-text'

  return (
    <section ref={section} id="what" aria-labelledby="what-heading" className="scroll-mt-20 overflow-x-clip px-[18px] py-11 lg:px-10 lg:py-16">
      <div className="mx-auto grid max-w-[980px] gap-7 lg:grid-cols-[0.9fr_1.1fr] lg:items-start lg:gap-12">
        <div>
          <div>
            <p {...slide(eyebrow)}>{a.eyebrow}</p>
          </div>
          <div>
            <h2 id="what-heading" {...slide(cn(sectionHeading, 'lw-title relative inline-block pb-1.5'))}>
              <Phrases text={a.title} />
            </h2>
          </div>
          <div>
            <p {...slide('mb-5 mt-1.5 text-[15px] text-muted-foreground')}>{a.lead}</p>
          </div>
          <div>
            <p {...slide('mb-2 text-[13px] text-muted-foreground')}>{a.sharedBy}</p>
          </div>
          <div>
            <div data-roles {...slide('mb-[18px] flex flex-wrap gap-1.5')}>
              {a.roles.map((role) => (
                <span key={role} className="rounded-full bg-primary-soft px-[11px] py-1 text-[13px] font-semibold text-primary-text">
                  {role}
                </span>
              ))}
            </div>
          </div>
          <div>
            <p {...slide('flex items-center gap-2 text-sm text-muted-foreground')}>
              <KeyRound className="size-5 shrink-0 text-primary-text" strokeWidth={1.5} aria-hidden />
              {a.signIn}
            </p>
          </div>
        </div>
        <div>
          <div>
            <p {...slide(eyebrow)}>{a.can}</p>
          </div>
          <ol>
            {a.items.map((item) => {
              const Icon = ICONS[item.icon]
              return (
                // Keyed by what does not change with the language: a new row would not be watched.
                <li key={item.icon}>
                  <div {...slide('lw-row')}>
                    <span className="lw-icon">
                      <Icon className="size-5" strokeWidth={1.5} aria-hidden />
                    </span>
                    <span>
                      <b className="block text-base leading-[1.35]">{item.title}</b>
                      <small className="mt-0.5 block text-sm text-muted-foreground">{item.body}</small>
                    </span>
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    </section>
  )
}
