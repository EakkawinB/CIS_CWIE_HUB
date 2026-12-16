'use client'

import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Briefcase } from 'lucide-react'
import { PreviewCard } from './preview-card'
import { EASE, EntryLinks, Phrases, useLandingCopy } from './shared'
import { useStill } from './use-still'

const WORD_MS = 2500

/** One word at a time: the old one leaves completely before the next arrives. */
function RotatingWord({ words }: { words: string[] }) {
  const still = useStill()
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (still) return
    const timer = window.setInterval(() => setIndex((current) => current + 1), WORD_MS)
    return () => window.clearInterval(timer)
  }, [still])

  const word = words[still ? 0 : index % words.length]

  return (
    // The hidden copies make the box as wide as the longest word, so nothing shifts.
    <span className="inline-grid justify-items-start font-semibold text-primary-text" aria-hidden>
      {words.map((each) => (
        <span key={each} className="invisible col-start-1 row-start-1">
          {each}
        </span>
      ))}
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={word}
          data-rotating-word
          className="rotating-underline col-start-1 row-start-1 pb-1"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } }}
          exit={{ opacity: 0, y: -10, transition: { duration: 0.35, ease: EASE } }}
        >
          {word}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

export function Hero() {
  const { t } = useLandingCopy()

  // Fade and rise in layers. The buttons are clickable from the first frame.
  const layer = (order: number) => ({
    initial: { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.32, delay: order * 0.07, ease: EASE },
  })

  return (
    <section id="hero" className="relative px-4 pb-16 pt-28 sm:px-6 lg:pb-24 lg:pt-36">
      {/* Left-aligned on every width, with the card beside it on a desktop (guide .lp-hero). */}
      <div className="mx-auto max-w-3xl lg:grid lg:min-h-[520px] lg:max-w-6xl lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-12">
        <div>
          <motion.p {...layer(0)} className="flex items-center gap-1.5 font-semibold text-primary-text">
            <Briefcase className="size-[18px] shrink-0" aria-hidden />
            {t.hero.eyebrow}
          </motion.p>
          <motion.h1 {...layer(1)} className="mb-3 mt-2.5 text-balance text-[clamp(28px,5.5vw,44px)] font-bold leading-[1.15] tracking-[-0.01em] lg:text-[52px]">
            <Phrases text={t.hero.title} />
          </motion.h1>
          <motion.p {...layer(2)} className="max-w-[56ch] text-pretty text-[17px] text-muted-foreground">
            {t.hero.body}
          </motion.p>
          <motion.div {...layer(3)} className="mt-5">
            <EntryLinks sweep />
          </motion.div>
          <motion.p {...layer(4)} className="mt-6 flex flex-wrap gap-x-2 text-[17px] font-semibold leading-[1.7]">
            <span className="font-medium text-muted-foreground">{t.hero.rotatingLead}</span>
            <RotatingWord words={t.hero.words} />
            <span className="sr-only">{t.hero.wordsSentence}</span>
          </motion.p>
        </div>
        <motion.div {...layer(2)} className="hidden lg:block">
          <PreviewCard />
        </motion.div>
      </div>
    </section>
  )
}
