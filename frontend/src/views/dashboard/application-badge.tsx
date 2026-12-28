// docs/ui-guide.html .badge, for an application's status.
import { Check, Clock, type LucideIcon } from 'lucide-react'

import type { DashboardTone } from '@/components/dashboard/dashboard-primitives'
import { cn } from '@/lib/utils'

const TONES: Partial<Record<DashboardTone, string>> = {
  success: 'bg-success-bg text-success',
  warning: 'bg-warning-bg text-warning',
  destructive: 'bg-destructive-bg text-destructive',
  info: 'bg-info-bg text-info',
  neutral: 'bg-muted text-muted-foreground',
}

export function ApplicationBadge({
  label,
  tone,
  icon = false,
}: {
  label: string
  tone: DashboardTone
  /** True for the tone's own mark, or the mark to draw. */
  icon?: boolean | LucideIcon
}) {
  const Icon = typeof icon !== 'boolean' ? icon : tone === 'success' ? Check : tone === 'warning' ? Clock : null
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 text-[13px] font-semibold leading-[1.7]',
        TONES[tone]
      )}
    >
      {icon && Icon ? <Icon aria-hidden="true" className="size-[1em] shrink-0" /> : null}
      {label}
    </span>
  )
}
