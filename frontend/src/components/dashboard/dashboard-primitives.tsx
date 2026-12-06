'use client'

import type { ReactNode } from 'react'
import {
  AlertCircle,
  DatabaseZap,
  Inbox,
  LoaderCircle,
  RefreshCw,
} from 'lucide-react'

import { cn } from '@/lib/utils'

export type DashboardTone = 'primary' | 'secondary' | 'neutral' | 'success'

const toneStyles: Record<DashboardTone, string> = {
  primary: 'bg-primary/10 text-primary ring-primary/15',
  secondary: 'bg-secondary/10 text-secondary ring-secondary/15',
  neutral: 'bg-muted text-muted-foreground ring-border',
  success: 'bg-emerald-500/10 text-emerald-700 ring-emerald-600/15 dark:text-emerald-300',
}

export function DashboardSection({
  id,
  eyebrow,
  title,
  description,
  action,
  className,
  children,
}: {
  id?: string
  eyebrow?: string
  title: string
  description?: string
  action?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section id={id} className={cn('scroll-mt-28', className)}>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          {eyebrow ? (
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-primary">
              {eyebrow}
            </p>
          ) : null}
          <h2 className="font-display text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            {title}
          </h2>
          {description ? (
            <p className="mt-2 text-sm leading-6 text-muted-foreground md:text-base">
              {description}
            </p>
          ) : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export function MetricCard({
  icon: Icon,
  label,
  value,
  detail,
  tone = 'neutral',
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: ReactNode
  detail?: string
  tone?: DashboardTone
}) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-[0_10px_30px_-24px_rgba(59,35,48,0.65)] transition duration-300 hover:-translate-y-0.5 hover:border-primary/25">
      <div
        className="absolute -right-10 -top-10 size-28 rounded-full bg-primary/5 blur-2xl transition group-hover:bg-primary/10"
        aria-hidden="true"
      />
      <div className="relative flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            {label}
          </p>
          <p className="mt-2 font-display text-3xl font-bold tracking-tight text-foreground">
            {value}
          </p>
          {detail ? (
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
          ) : null}
        </div>
        <span
          className={cn(
            'grid size-11 shrink-0 place-items-center rounded-xl ring-1 transition group-hover:scale-105',
            toneStyles[tone]
          )}
        >
          <Icon className="size-5" />
        </span>
      </div>
    </div>
  )
}

export function DashboardSkeleton() {
  return (
    <div className="grid gap-4" aria-label="Loading" aria-busy="true">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-36 animate-pulse rounded-2xl border border-border bg-card"
          />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-3xl border border-border bg-card" />
    </div>
  )
}

export function DashboardError({
  title,
  description,
  onRetry,
}: {
  title: string
  description: string
  onRetry?: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-4 rounded-2xl border border-destructive/25 bg-destructive/5 p-6 sm:flex-row sm:items-center"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-destructive/10 text-destructive">
        <AlertCircle className="size-5" />
      </span>
      <div className="flex-1">
        <h3 className="font-semibold text-foreground">{title}</h3>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-background px-3 text-sm font-semibold text-foreground transition hover:bg-muted"
        >
          <RefreshCw className="size-4" />
          Retry
        </button>
      ) : null}
    </div>
  )
}

export function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
  className,
}: {
  title: string
  description: string
  icon?: React.ComponentType<{ className?: string }>
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex min-h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-muted/25 px-6 py-10 text-center',
        className
      )}
    >
      <span className="grid size-12 place-items-center rounded-2xl bg-card text-muted-foreground shadow-sm ring-1 ring-border">
        <Icon className="size-5" />
      </span>
      <h3 className="mt-4 font-semibold text-foreground">{title}</h3>
      <p className="mt-1 max-w-md text-sm leading-6 text-muted-foreground">
        {description}
      </p>
    </div>
  )
}

export function DataUnavailable({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-dashed border-primary/30 bg-primary/5 p-6">
      <div className="absolute right-0 top-0 size-32 rounded-full bg-primary/10 blur-3xl" />
      <div className="relative flex gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-card text-primary ring-1 ring-primary/15">
          <DatabaseZap className="size-5" />
        </span>
        <div>
          <h3 className="font-semibold text-foreground">{title}</h3>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
    </div>
  )
}

export function StatusPill({
  label,
  tone = 'neutral',
}: {
  label: string
  tone?: DashboardTone
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1',
        toneStyles[tone]
      )}
    >
      {label}
    </span>
  )
}

export function InlineLoader({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
      <LoaderCircle className="size-4 animate-spin" />
      {label}
    </span>
  )
}

export function formatDate(
  value: string | null | undefined,
  language: 'en' | 'th'
): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function formatNumber(
  value: number | null | undefined,
  language: 'en' | 'th'
): string {
  if (value === null || value === undefined) return '—'
  return new Intl.NumberFormat(language === 'th' ? 'th-TH' : 'en-US').format(value)
}
