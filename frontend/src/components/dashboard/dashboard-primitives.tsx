'use client'

import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import {
  AlertCircle,
  DatabaseZap,
  Inbox,
  LockKeyhole,
  RefreshCw,
  X,
} from 'lucide-react'

import { LoadingIndicator, LoadingState, LoadingSkeleton, LoadingOverlay } from '@/components/loading-state'
import { cn } from '@/lib/utils'

export { LoadingIndicator, LoadingState, LoadingSkeleton, LoadingOverlay } from '@/components/loading-state'

export type DashboardTone =
  | 'primary'
  | 'secondary'
  | 'neutral'
  | 'success'
  | 'warning'
  | 'destructive'
  | 'info'

const toneStyles: Record<DashboardTone, string> = {
  primary: 'bg-primary/10 text-primary ring-primary/15',
  secondary: 'bg-secondary/10 text-secondary ring-secondary/15',
  neutral: 'bg-muted text-muted-foreground ring-border',
  success: 'bg-success/10 text-success ring-success/20',
  warning: 'bg-warning/10 text-warning ring-warning/20',
  destructive: 'bg-destructive/10 text-destructive ring-destructive/20',
  info: 'bg-info/10 text-info ring-info/20',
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
    <div className="dashboard-motion group relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-sm transition hover:border-primary/25">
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

export function DashboardSkeleton({
  loadingLabel = 'Loading',
}: {
  loadingLabel?: string
}) {
  return (
    <LoadingState
      variant="page"
      size="md"
      tone="primary"
      label={loadingLabel}
      showLabel={false}
      skeleton="metrics"
      className="min-h-[24rem]"
    />
  )
}

export function DashboardError({
  title,
  description,
  onRetry,
  retryLabel = 'Retry',
}: {
  title: string
  description: string
  onRetry?: () => void
  retryLabel?: string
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
        <DashboardButton
          type="button"
          variant="outline"
          size="md"
          onClick={onRetry}
        >
          <RefreshCw className="size-4" />
          {retryLabel}
        </DashboardButton>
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
      <span className="grid size-12 place-items-center rounded-xl bg-card text-muted-foreground shadow-sm ring-1 ring-border">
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

export function DashboardBadge({
  label,
  tone = 'neutral',
  className,
}: {
  label: string
  tone?: DashboardTone
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1',
        toneStyles[tone],
        className
      )}
    >
      {label}
    </span>
  )
}

export function InlineLoader({ label }: { label: string }) {
  return (
    <LoadingState
      variant="inline"
      size="sm"
      tone="primary"
      label={label}
      timeoutMs={0}
    />
  )
}

export type DashboardButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'destructive'

export type DashboardButtonSize = 'sm' | 'md' | 'lg'

const buttonVariants: Record<DashboardButtonVariant, string> = {
  primary: 'bg-primary text-primary-foreground hover:bg-primary/90',
  secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/90',
  outline:
    'border border-border bg-card text-foreground hover:border-primary/30 hover:bg-muted',
  ghost: 'text-foreground hover:bg-muted hover:text-foreground',
  destructive:
    'bg-destructive text-destructive-foreground hover:bg-destructive/90',
}

const buttonSizes: Record<DashboardButtonSize, string> = {
  sm: 'h-8 px-2.5 text-xs',
  md: 'h-9 px-3 text-sm',
  lg: 'h-10 px-4 text-sm',
}

export const DashboardButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: DashboardButtonVariant
    size?: DashboardButtonSize
    loading?: boolean
  }
>(function DashboardButton(
  {
    className,
    variant = 'primary',
    size = 'md',
    type = 'button',
    loading = false,
    ...props
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      {...props}
      aria-busy={loading || undefined}
      disabled={loading || props.disabled}
      className={cn(
        'dashboard-motion inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
        buttonSizes[size],
        buttonVariants[variant],
        className
      )}
    >
      {loading ? <LoadingIndicator size="sm" tone="primary" /> : null}
      {props.children}
    </button>
  )
})

export type DashboardFieldSize = 'sm' | 'md' | 'lg'

const fieldSizes: Record<DashboardFieldSize, string> = {
  sm: 'h-8',
  md: 'h-9',
  lg: 'h-10',
}

const fieldClasses =
  'w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground'

interface DashboardFieldProps {
  label: string
  error?: string
  hint?: string
  size?: DashboardFieldSize
  id?: string
}

function DashboardFieldFrame({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string
  label: string
  error?: string
  hint?: string
  children: ReactNode
}) {
  const descriptionId = error || hint ? `${id}-description` : undefined

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-foreground">
        {label}
      </label>
      {children}
      {error || hint ? (
        <p
          id={descriptionId}
          className={cn(
            'text-xs leading-5',
            error ? 'text-destructive' : 'text-muted-foreground'
          )}
        >
          {error || hint}
        </p>
      ) : null}
    </div>
  )
}

export const DashboardInput = forwardRef<
  HTMLInputElement,
  Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & DashboardFieldProps
>(function DashboardInput(
  { label, error, hint, size = 'lg', id, className, ...props },
  ref
) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const descriptionId = error || hint ? `${inputId}-description` : undefined

  return (
    <DashboardFieldFrame
      id={inputId}
      label={label}
      error={error}
      hint={hint}
    >
      <input
        ref={ref}
        id={inputId}
        aria-invalid={Boolean(error)}
        aria-describedby={descriptionId}
        className={cn(fieldClasses, fieldSizes[size], className)}
        {...props}
      />
    </DashboardFieldFrame>
  )
})

export const DashboardSelect = forwardRef<
  HTMLSelectElement,
  Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> & DashboardFieldProps
>(function DashboardSelect(
  { label, error, hint, size = 'lg', id, className, children, ...props },
  ref
) {
  const generatedId = useId()
  const selectId = id ?? generatedId
  const descriptionId = error || hint ? `${selectId}-description` : undefined

  return (
    <DashboardFieldFrame
      id={selectId}
      label={label}
      error={error}
      hint={hint}
    >
      <select
        ref={ref}
        id={selectId}
        aria-invalid={Boolean(error)}
        aria-describedby={descriptionId}
        className={cn(fieldClasses, fieldSizes[size], className)}
        {...props}
      >
        {children}
      </select>
    </DashboardFieldFrame>
  )
})

export const DashboardTextarea = forwardRef<
  HTMLTextAreaElement,
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'size'> & DashboardFieldProps
>(function DashboardTextarea(
  { label, error, hint, id, className, ...props },
  ref
) {
  const generatedId = useId()
  const textareaId = id ?? generatedId
  const descriptionId = error || hint ? `${textareaId}-description` : undefined

  return (
    <DashboardFieldFrame
      id={textareaId}
      label={label}
      error={error}
      hint={hint}
    >
      <textarea
        ref={ref}
        id={textareaId}
        aria-invalid={Boolean(error)}
        aria-describedby={descriptionId}
        className={cn(
          fieldClasses,
          'min-h-24 resize-y py-2 leading-6',
          className
        )}
        {...props}
      />
    </DashboardFieldFrame>
  )
})

export function DataTable({
  children,
  caption,
  stickyHeader = false,
  className,
}: {
  children: ReactNode
  caption?: string
  stickyHeader?: boolean
  className?: string
}) {
  return (
    <div className={cn('min-w-0 max-w-full overflow-x-auto rounded-xl border border-border', className)}>
      <table
        className={cn(
          'w-full min-w-max text-left text-xs',
          stickyHeader
            ? '[&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10 [&_thead]:bg-muted/95'
            : ''
        )}
      >
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        {children}
      </table>
    </div>
  )
}

export function DashboardPanel({
  children,
  className,
  as: Element = 'section',
}: {
  children: ReactNode
  className?: string
  as?: 'section' | 'div' | 'article'
}) {
  return (
    <Element
      className={cn(
        'dashboard-motion min-w-0 max-w-full rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6',
        className
      )}
    >
      {children}
    </Element>
  )
}

export function DashboardModuleHeader({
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

export function DashboardPanelTitle({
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

export function DashboardEmptyModule({
  title,
  description,
  compact = false,
  awaitingLabel,
}: {
  title: string
  description: string
  compact?: boolean
  awaitingLabel: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-primary/25 bg-primary/5 px-6 text-center',
        compact ? 'min-h-40 py-8' : 'min-h-72 py-12'
      )}
    >
      <span className="grid size-12 place-items-center rounded-xl bg-card text-primary shadow-sm ring-1 ring-primary/15">
        <DatabaseZap className="size-5" />
      </span>
      <h3 className="mt-4 font-semibold text-foreground">{title}</h3>
      <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">
        {description}
      </p>
      <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-xs font-bold text-primary ring-1 ring-primary/15">
        <LockKeyhole className="size-3.5" />
        {awaitingLabel}
      </span>
    </div>
  )
}

export function DashboardUnavailableButton({
  children,
  title,
  className,
}: {
  children: ReactNode
  title: string
  className?: string
}) {
  return (
    <DashboardButton
      type="button"
      disabled
      title={title}
      variant="outline"
      size="md"
      className={cn('cursor-not-allowed', className)}
    >
      {children}
    </DashboardButton>
  )
}

export function DashboardFilterBar({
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

export function DashboardDisabledInput({
  label,
  placeholder,
  icon,
}: {
  label?: string
  placeholder: string
  icon?: ReactNode
}) {
  return (
    <DashboardInput
      label={label ?? placeholder}
      placeholder={placeholder}
      disabled
      size="lg"
      className="md:w-80"
    />
  )
}

export function DashboardEndpointError({
  message,
  onRetry,
  title,
  retryLabel,
}: {
  message?: string | null
  onRetry?: () => void
  title: string
  retryLabel: string
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-4 rounded-2xl border border-destructive/20 bg-destructive/5 p-5 sm:flex-row sm:items-center"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card text-destructive ring-1 ring-destructive/15">
        <AlertCircle className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-foreground">
          {title}
        </p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{message}</p>
      </div>
      {onRetry ? (
        <DashboardButton
          type="button"
          variant="outline"
          size="md"
          onClick={onRetry}
        >
          {retryLabel}
        </DashboardButton>
      ) : null}
    </div>
  )
}

const focusableSelector =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function DashboardDialog({
  open,
  onOpenChange,
  title,
  description,
  closeLabel,
  children,
  footer,
  className,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  closeLabel: string
  children: ReactNode
  footer?: ReactNode
  className?: string
}) {
  const titleId = useId()
  const descriptionId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  const onOpenChangeRef = useRef(onOpenChange)
  onOpenChangeRef.current = onOpenChange

  useEffect(() => {
    if (!open) return

    returnFocusRef.current = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const focusFirst = window.setTimeout(() => {
      const first = dialogRef.current?.querySelector<HTMLElement>(focusableSelector)
      first?.focus()
    }, 0)

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onOpenChangeRef.current(false)
        return
      }

      if (event.key !== 'Tab' || !dialogRef.current) return

      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(focusableSelector)
      )
      if (focusable.length === 0) {
        event.preventDefault()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      window.clearTimeout(focusFirst)
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      returnFocusRef.current?.focus()
    }
  }, [open])

  if (!open) return null

  return (
    <div
      className="dashboard-motion fixed inset-0 z-50 grid place-items-center bg-foreground/30 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onOpenChangeRef.current(false)
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className={cn(
          'max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-lg',
          className
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="font-display text-lg font-bold text-foreground">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="mt-1 text-sm leading-6 text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          <DashboardButton
            type="button"
            variant="ghost"
            size="sm"
            className="size-8 shrink-0 px-0"
            aria-label={closeLabel}
            onClick={() => onOpenChangeRef.current(false)}
          >
            <X className="size-4" />
          </DashboardButton>
        </div>
        <div className="mt-5">{children}</div>
        {footer ? <div className="mt-6 flex justify-end gap-2">{footer}</div> : null}
      </div>
    </div>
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
