'use client'

import { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'

interface LoginLoadingOverlayProps {
  onComplete?: () => void
}

const LOADING_MS = 4000

export { LoginLoadingOverlay as LoadingScreen }

export function LoginLoadingOverlay({
  onComplete,
  label,
}: LoginLoadingOverlayProps & { label?: string }) {
  const { language } = useLanguage()
  const t = getTranslation(language)
  const reduceMotion = useReducedMotion()
  const onCompleteRef = useRef(onComplete)
  onCompleteRef.current = onComplete

  useEffect(() => {
    if (!onCompleteRef.current) return
    const timer = window.setTimeout(() => onCompleteRef.current?.(), LOADING_MS)
    return () => window.clearTimeout(timer)
  }, [])

  const text = label ?? t.authBoundary.loadingExperience

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.2 }}
      className="fixed inset-0 z-100 flex items-center justify-center bg-background/80 backdrop-blur-md"
      role="status"
      aria-live="polite"
      aria-label={text}
    >
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: reduceMotion ? 0 : 0.25 }}
        className="flex w-full max-w-sm flex-col items-center gap-5 rounded-2xl border border-border bg-card p-8 shadow-lg"
      >
        <img
          src="/cis-kmutnb-logo.png"
          alt="CIS KMUTNB Logo"
          className="size-16 object-contain"
        />

        <div className="text-center">
          <h2 className="text-lg font-bold text-foreground">CIS CWIE Hub</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t.authBoundary.cooperativeEducationPlatform}
          </p>
        </div>

        <motion.div
          className="size-10 rounded-full border-[3px] border-primary/15 border-t-primary"
          animate={reduceMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 0.9, repeat: reduceMotion ? 0 : Infinity, ease: 'linear' }}
        />

        <motion.p
          className="text-sm font-medium text-muted-foreground"
          animate={reduceMotion ? undefined : { opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 1.5, repeat: reduceMotion ? 0 : Infinity }}
        >
          {text}
        </motion.p>
      </motion.div>
    </motion.div>
  )
}
