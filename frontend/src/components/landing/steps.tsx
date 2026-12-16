'use client'

import { useRef } from 'react'
import { motion, useScroll } from 'motion/react'
import { EASE, Reveal, Section, useLandingCopy } from './shared'
import { useStill } from './use-still'

export function Steps() {
  const { t } = useLandingCopy()
  const still = useStill()
  const list = useRef<HTMLDivElement>(null)
  // The line draws as the list travels up the screen.
  const { scrollYProgress } = useScroll({ target: list, offset: ['start 80%', 'end 60%'] })

  return (
    <Section id="steps" title={t.steps.title}>
      {/* docs/ui-guide.html .tl: a line with hollow dots, down the side on a phone and across the top on a desktop. */}
      <div ref={list} className="relative pl-[34px] lg:pl-0 lg:pt-[30px]">
        <span aria-hidden className="absolute bottom-1.5 left-[11px] top-1.5 w-0.5 rounded-sm bg-border lg:hidden" />
        <motion.span aria-hidden className="absolute bottom-1.5 left-[11px] top-1.5 w-0.5 origin-top rounded-sm bg-primary-text lg:hidden" style={{ scaleY: still ? 1 : scrollYProgress }} />
        <span aria-hidden className="absolute left-[7px] right-[7px] top-[6px] hidden h-0.5 rounded-sm bg-border lg:block" />
        <motion.span aria-hidden className="absolute left-[7px] right-[7px] top-[6px] hidden h-0.5 origin-left rounded-sm bg-primary-text lg:block" style={{ scaleX: still ? 1 : scrollYProgress }} />
        <ol className="lg:grid lg:grid-cols-6 lg:gap-4">
          {t.steps.items.map((step, index) => (
            <li key={step.title} className="relative pb-[18px] last:pb-0 lg:pb-0">
              <motion.span
                aria-hidden
                data-step-dot
                className="absolute -left-[29px] top-1 z-10 size-3.5 rounded-full border-[3px] border-primary-text bg-card lg:-top-[30px] lg:left-0"
                initial={{ scale: 1 }}
                whileInView={{ scale: [0.6, 1.3, 1] }}
                viewport={{ once: true, margin: '0px 0px -38% 0px' }}
                transition={{ duration: 0.32, ease: EASE }}
              />
              <Reveal delay={index * 0.07}>
                <h3 className="font-bold">{step.title}</h3>
                <p className="text-sm text-muted-foreground">{step.body}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </Section>
  )
}
