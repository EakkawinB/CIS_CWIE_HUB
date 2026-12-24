'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Briefcase } from 'lucide-react'
import { PreviewCard } from './preview-card'
import { Parallax, RevealTitle } from './motion'
import { EASE, EntryLinks, useLandingCopy } from './shared'
import { useStill } from './use-still'

const WORD_MS = 2500
const never = () => () => {}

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

  // The word and row animations are CSS: they wait for hydration, like the layers around them.
  const mounted = useSyncExternalStore(never, () => true, () => false)

  // Fade and rise in layers. The buttons are clickable from the first frame.
  const layer = (order: number) => ({
    initial: { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.32, delay: order * 0.07, ease: EASE },
  })

  return (
    <section id="hero" data-mounted={mounted || undefined} className="relative px-[18px] pb-14 pt-[120px] lg:px-10 lg:pb-20 lg:pt-36">
      {/* Left-aligned on every width, with the card beside it on a desktop (guide .lp-hero). */}
      <div className="mx-auto max-w-3xl lg:grid lg:min-h-[368px] lg:max-w-[980px] lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-12">
        <div>
          <motion.p {...layer(0)} className="flex items-center gap-1.5 font-semibold text-primary-text">
            <Briefcase className="size-[18px] shrink-0" aria-hidden />
            {t.hero.eyebrow}
          </motion.p>
          <motion.h1 {...layer(1)} className="mb-3 mt-2.5 text-balance text-[clamp(28px,5.5vw,44px)] font-bold leading-[1.15] tracking-[-0.01em] lg:text-[52px]">
            <RevealTitle parts={t.hero.titleParts} />
          </motion.h1>
          <motion.p {...layer(2)} className="max-w-[56ch] text-pretty text-[15px] text-muted-foreground">
            {t.hero.body}
          </motion.p>
          <motion.div {...layer(3)} className="mt-5">
            <EntryLinks />
          </motion.div>
          <motion.p {...layer(4)} className="mt-6 flex flex-wrap gap-x-2 text-[17px] font-semibold leading-[1.7]">
            <span className="font-medium text-muted-foreground">{t.hero.rotatingLead}</span>
            <RotatingWord words={t.hero.words} />
            <span className="sr-only">{t.hero.wordsSentence}</span>
          </motion.p>
        </div>
        <Parallax className="hidden min-w-0 lg:block">
          {/* guide hpIn: 600ms after 200ms */}
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.2, ease: EASE }}>
            <PreviewCard />
          </motion.div>
        </Parallax>
      </div>
    </section>
  )
}
