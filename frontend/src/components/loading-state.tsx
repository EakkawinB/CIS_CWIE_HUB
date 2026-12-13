'use client'

import { useLayoutEffect, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Image from 'next/image'

import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'

export type LoadingVariant =
  | 'page'
  | 'section'
  | 'card'
  | 'cards'
  | 'table'
  | 'panel'
  | 'inline'
  | 'button'
  | 'overlay'

export type LoadingSize = 'sm' | 'md' | 'lg'
export type LoadingSpeed = 'calm' | 'normal' | 'brisk'
export type LoadingTone =
  | 'neutral'
  | 'primary'
  | 'success'
  | 'warning'
  | 'destructive'
export type LoadingSkeletonShape =
  | 'none'
  | 'metrics'
  | 'table'
  | 'cards'
  | 'panel'
  | 'form'

export interface LoadingStateProps {
  variant?: LoadingVariant
  size?: LoadingSize
  speed?: LoadingSpeed
  tone?: LoadingTone
  label?: string
  showLabel?: boolean
  className?: string
  skeleton?: LoadingSkeletonShape
  rows?: number
  columns?: number
  timeoutMs?: number
  timeoutLabel?: string
  onTimeout?: () => void
  children?: ReactNode
}

const sizeClasses: Record<LoadingSize, string> = {
  sm: 'size-4 gap-0.5',
  md: 'size-5 gap-1',
  lg: 'size-5 gap-1',
}

const toneClasses: Record<LoadingTone, string> = {
  neutral: 'text-muted-foreground',
  primary: 'text-primary',
  success: 'text-success',
  warning: 'text-warning',
  destructive: 'text-destructive',
}

const defaultTimeoutMs: Record<LoadingVariant, number> = {
  page: 12_000,
  section: 8_000,
  card: 8_000,
  cards: 8_000,
  table: 8_000,
  panel: 8_000,
  inline: 5_000,
  button: 6_000,
  overlay: 12_000,
}

function useTimeoutMessage(
  timeoutMs: number | undefined,
  timeoutLabel: string | undefined,
  onTimeout: (() => void) | undefined
) {
  const [timedOut, setTimedOut] = useState(false)
  const callbackRef = useRef(onTimeout)
  useLayoutEffect(() => {
    callbackRef.current = onTimeout
  })

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- clears the timeout flag when the duration changes; rewrite with the shared loader in feat/landing-login
    setTimedOut(false)
    if (!timeoutMs) return
    const timer = window.setTimeout(() => {
      setTimedOut(true)
      callbackRef.current?.()
    }, timeoutMs)
    return () => window.clearTimeout(timer)
  }, [timeoutMs])

  return timedOut ? timeoutLabel : undefined
}

export function LoadingIndicator({
  size = 'md',
  speed = 'normal',
  tone = 'primary',
  className,
}: {
  size?: LoadingSize
  speed?: LoadingSpeed
  tone?: LoadingTone
  className?: string
}) {
  return (
    <span
      className={cn(
        'loading-pixel-indicator grid shrink-0 grid-cols-3 place-items-center',
        sizeClasses[size],
        toneClasses[tone],
        className
      )}
      data-speed={speed}
      aria-hidden="true"
    >
      {Array.from({ length: 9 }, (_, index) => (
        <span key={index} className="loading-pixel size-1 rounded-[1px] bg-current" />
      ))}
    </span>
  )
}

export function LoadingSkeleton({
  shape = 'none',
  rows = 2,
  columns = 4,
  className,
}: {
  shape?: LoadingSkeletonShape
  rows?: number
  columns?: number
  className?: string
}) {
  if (shape === 'none') return null

  if (shape === 'metrics') {
    return (
      <div className={cn('grid gap-4', className)}>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: Math.max(2, Math.min(columns, 4)) }, (_, index) => (
            <div key={index} className="loading-skeleton h-36 rounded-2xl border border-border bg-card" />
          ))}
        </div>
        <div className="loading-skeleton h-72 rounded-2xl border border-border bg-card" />
      </div>
    )
  }

  if (shape === 'table') {
    return (
      <div className={cn('overflow-hidden rounded-xl border border-border', className)}>
        <div className="loading-skeleton h-11 border-b border-border bg-muted/60" />
        {Array.from({ length: Math.max(1, rows) }, (_, rowIndex) => (
          <div key={rowIndex} className="grid grid-cols-4 gap-3 border-b border-border p-4 last:border-b-0">
            {Array.from({ length: Math.max(2, Math.min(columns, 6)) }, (_, columnIndex) => (
              <div key={columnIndex} className="loading-skeleton h-4 rounded bg-muted/70" />
            ))}
          </div>
        ))}
      </div>
    )
  }

  if (shape === 'cards') {
    return (
      <div className={cn('grid gap-4 md:grid-cols-2 xl:grid-cols-3', className)}>
        {Array.from({ length: Math.max(1, rows) }, (_, index) => (
          <div key={index} className="loading-skeleton h-32 rounded-2xl border border-border bg-card" />
        ))}
      </div>
    )
  }

  if (shape === 'form') {
    return (
      <div className={cn('grid gap-4', className)}>
        {Array.from({ length: Math.max(1, rows) }, (_, index) => (
          <div key={index} className="grid gap-2">
            <div className="loading-skeleton h-4 w-28 rounded bg-muted/70" />
            <div className="loading-skeleton h-10 rounded-lg border border-border bg-card" />
          </div>
        ))}
      </div>
    )
  }

  return <div className={cn('loading-skeleton h-48 rounded-2xl border border-border bg-card', className)} />
}

export function LoadingState({
  variant = 'section',
  size = 'md',
  speed = 'normal',
  tone = 'primary',
  label,
  showLabel = true,
  className,
  skeleton = 'none',
  rows = 2,
  columns = 4,
  timeoutMs,
  timeoutLabel,
  onTimeout,
  children,
}: LoadingStateProps) {
  const { language } = useLanguage()
  const fallbackLabel = language === 'th' ? 'กำลังโหลดข้อมูล' : 'Loading information'
  const fallbackTimeoutLabel =
    timeoutLabel ??
    (language === 'th'
      ? 'กำลังใช้เวลานานกว่าปกติ'
      : 'This is taking longer than expected')
  const effectiveTimeout =
    timeoutMs === 0 ? undefined : timeoutMs ?? defaultTimeoutMs[variant]
  const delayedLabel = useTimeoutMessage(
    effectiveTimeout,
    fallbackTimeoutLabel,
    onTimeout
  )
  const accessibleLabel = label ?? fallbackLabel
  const visibleLabel = delayedLabel ?? accessibleLabel

  const isCompact = variant === 'inline' || variant === 'button'
  const skeletonShape = skeleton === 'none' && variant === 'page' ? 'metrics' : skeleton

  const content = useMemo(() => {
    if (isCompact) {
      return (
        <>
          <LoadingIndicator size={size} speed={speed} tone={tone} />
          {showLabel ? <span className="text-sm font-medium text-muted-foreground">{visibleLabel}</span> : null}
        </>
      )
    }

    return (
      <>
        {skeletonShape !== 'none' ? (
          <LoadingSkeleton shape={skeletonShape} rows={rows} columns={columns} />
        ) : (
          <div className="loading-grid-surface flex min-h-28 items-center justify-center rounded-2xl border border-border bg-card/60">
            <LoadingIndicator size={size} speed={speed} tone={tone} />
          </div>
        )}
        {showLabel ? <p className="text-sm font-medium text-muted-foreground">{visibleLabel}</p> : null}
      </>
    )
  }, [columns, isCompact, rows, showLabel, size, skeletonShape, speed, tone, visibleLabel])

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={accessibleLabel}
      className={cn(
        'dashboard-loading-state',
        isCompact
          ? 'inline-flex min-h-0 items-center gap-2'
          : 'flex min-h-24 flex-col items-center justify-center gap-4 text-center',
        variant === 'page' && 'min-h-96',
        variant === 'overlay' && 'min-h-88',
        className
      )}
      data-variant={variant}
      data-speed={speed}
      data-tone={tone}
    >
      {content}
      {children}
    </div>
  )
}

export function LoadingOverlay({
  label,
  title = 'CIS CWIE Hub',
  description,
  logoSrc = '/cis-kmutnb-logo.png',
  logoAlt = 'CIS KMUTNB Logo',
  className,
}: {
  label?: string
  title?: string
  description?: string
  logoSrc?: string
  logoAlt?: string
  className?: string
}) {
  const { language } = useLanguage()
  const fallbackDescription =
    description ??
    (language === 'th'
      ? 'ระบบการศึกษาร่วมหลักสูตร'
      : 'Cooperative Education Platform')

  return (
    <div
      className={cn(
        'fixed inset-0 z-100 flex items-center justify-center bg-background/80 backdrop-blur-md',
        className
      )}
    >
      <div className="flex w-full max-w-sm flex-col items-center gap-5 rounded-2xl border border-border bg-card p-8 shadow-lg">
        <Image src={logoSrc} alt={logoAlt} width={64} height={64} loading="eager" className="size-16 object-contain" />
        <div className="text-center">
          <h2 className="text-lg font-bold text-foreground">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{fallbackDescription}</p>
        </div>
        <LoadingState
          variant="inline"
          size="lg"
          tone="primary"
          label={label}
          className="min-h-0"
        />
      </div>
    </div>
  )
}
