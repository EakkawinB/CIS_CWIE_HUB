'use client'

import { useRef } from 'react'
import { motion, useScroll } from 'motion/react'
import { Reveal, Section, useLandingCopy } from './shared'
import { useStill } from './use-still'

export function Steps() {
  const { t } = useLandingCopy()
  const still = useStill()
  const list = useRef<HTMLDivElement>(null)
  // The line draws as the list travels up the screen.
  const { scrollYProgress } = useScroll({ target: list, offset: ['start 80%', 'end 60%'] })

  return (
    <Section id="steps" title={t.steps.title}>
      <div ref={list} className="relative mx-auto max-w-2xl">
        <span aria-hidden className="absolute bottom-3 left-[1.3rem] top-3 w-px bg-border" />
        <motion.span
          aria-hidden
          className="absolute bottom-3 left-[1.3rem] top-3 w-px origin-top bg-primary"
          style={{ scaleY: still ? 1 : scrollYProgress }}
        />
        <ol className="space-y-6">
          {t.steps.items.map((step, index) => (
            <li key={step.title}>
              <Reveal delay={index * 0.07} className="relative flex gap-4">
                <span className="relative z-10 grid size-11 shrink-0 place-items-center rounded-full border border-border bg-card font-bold tabular-nums text-primary-text">
                  {index + 1}
                </span>
                <div className="pt-2">
                  <h3 className="font-semibold">{step.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{step.body}</p>
                </div>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </Section>
  )
}
