'use client'

import type { ReactNode } from 'react'
import { DatabaseZap, LockKeyhole } from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'

export function AdminModuleHeader({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h2 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
          {title}
        </h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
          {description}
        </p>
      </div>
      {action}
    </div>
  )
}

export function AdminPanel({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        'rounded-2xl border border-border bg-card p-5 shadow-[0_14px_36px_-30px_rgba(59,35,48,0.75)] sm:p-6',
        className
      )}
    >
      {children}
    </section>
  )
}

export function AdminPanelTitle({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h3 className="font-display text-lg font-bold text-foreground">{title}</h3>
        {description ? (
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  )
}

export function AdminEmptyModule({
  title,
  description,
  compact = false,
}: {
  title: string
  description: string
  compact?: boolean
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-primary/25 bg-primary/5 px-6 text-center',
        compact ? 'min-h-40 py-8' : 'min-h-72 py-12'
      )}
    >
      <span className="grid size-12 place-items-center rounded-2xl bg-card text-primary shadow-sm ring-1 ring-primary/15">
        <DatabaseZap className="size-5" />
      </span>
      <h3 className="mt-4 font-semibold text-foreground">{title}</h3>
      <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">
        {description}
      </p>
      <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-xs font-bold text-primary ring-1 ring-primary/15">
        <LockKeyhole className="size-3.5" />
        {isThai ? 'รอข้อมูลระบบ (Phase 2)' : 'Awaiting system data (Phase 2)'}
      </span>
    </div>
  )
}

export function AdminUnavailableButton({
  children,
  title,
  className,
}: {
  children: ReactNode
  title: string
  className?: string
}) {
  return (
    <button
      type="button"
      disabled
      title={title}
      className={cn(
        'inline-flex h-9 cursor-not-allowed items-center gap-2 rounded-lg border border-border bg-muted px-3 text-xs font-semibold text-muted-foreground opacity-70',
        className
      )}
    >
      {children}
    </button>
  )
}

export function AdminFilterBar({
  children,
}: {
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 md:flex-row md:items-center md:justify-between">
      {children}
    </div>
  )
}

export function AdminDisabledInput({
  placeholder,
  icon,
}: {
  placeholder: string
  icon?: ReactNode
}) {
  return (
    <div className="relative w-full md:w-80">
      {icon ? (
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
          {icon}
        </span>
      ) : null}
      <input
        type="text"
        disabled
        placeholder={placeholder}
        className={cn(
          'h-10 w-full rounded-xl border border-border bg-muted/55 px-3 text-sm text-muted-foreground outline-none',
          icon && 'pl-9'
        )}
      />
    </div>
  )
}
