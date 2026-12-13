'use client'

import { useLayoutEffect, useEffect, useRef } from 'react'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'
import { LoadingOverlay } from '@/components/loading-state'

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
  const onCompleteRef = useRef(onComplete)
  useLayoutEffect(() => {
    onCompleteRef.current = onComplete
  })

  useEffect(() => {
    if (!onCompleteRef.current) return
    const timer = window.setTimeout(() => onCompleteRef.current?.(), LOADING_MS)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <LoadingOverlay
      label={label ?? t.authBoundary.loadingExperience}
      description={t.authBoundary.cooperativeEducationPlatform}
    />
  )
}
