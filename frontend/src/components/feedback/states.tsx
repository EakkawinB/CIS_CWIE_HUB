import type { ReactNode } from 'react'
import { CircleAlert, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Nothing to show yet: an icon and one line, in the style of the section around it. */
export function EmptyState({ icon: Icon, message, className }: { icon: LucideIcon; message: string; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center gap-3 rounded-lg border border-border bg-card p-8 text-center', className)}>
      <Icon className="size-7 text-primary-text" strokeWidth={1.5} aria-hidden />
      <p className="text-sm text-muted-foreground">{message}</p>
    </div>
  )
}

export function ErrorState({ title, body, action, className }: { title: string; body?: string; action?: ReactNode; className?: string }) {
  return (
    <div role="alert" className={cn('flex flex-col items-center gap-3 rounded-lg border border-destructive/30 bg-card p-8 text-center', className)}>
      <CircleAlert className="size-7 text-destructive" strokeWidth={1.5} aria-hidden />
      <p className="font-semibold">{title}</p>
      {body && <p className="text-sm text-muted-foreground">{body}</p>}
      {action}
    </div>
  )
}
