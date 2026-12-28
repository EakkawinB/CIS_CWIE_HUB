'use client'

import { useCallback, useEffect, useState } from 'react'
import { fetchLanding, type LandingData } from '@/lib/public-api'
import { ErrorState } from '@/components/feedback/states'
import { outlineButton, useLandingCopy } from './shared'

export type Landing =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: LandingData }

/** One request feeds the positions, companies and eligibility sections. */
export function useLanding(): [Landing, () => void] {
  const [landing, setLanding] = useState<Landing>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    fetchLanding().then(
      (data) => active && setLanding({ status: 'ready', data }),
      () => active && setLanding({ status: 'error' })
    )
    return () => {
      active = false
    }
  }, [attempt])

  const retry = useCallback(() => {
    setLanding({ status: 'loading' })
    setAttempt((current) => current + 1)
  }, [])

  return [landing, retry]
}

export function LoadError({ retry }: { retry: () => void }) {
  const { t } = useLandingCopy()
  return (
    <ErrorState
      title={t.loadError}
      action={
        <button type="button" onClick={retry} className={outlineButton}>
          {t.retry}
        </button>
      }
    />
  )
}

export function Skeletons({ count, className }: { count: number; className: string }) {
  const { t } = useLandingCopy()
  return (
    <div className={className} role="status" aria-label={t.loading}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="loading-skeleton h-32 animate-pulse rounded-lg motion-reduce:animate-none" />
      ))}
    </div>
  )
}
