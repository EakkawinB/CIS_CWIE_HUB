'use client'

import type { ComponentProps } from 'react'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { cn } from '@/lib/utils'

export const Dialog = DialogPrimitive.Root
export const DialogTitle = DialogPrimitive.Title
export const DialogDescription = DialogPrimitive.Description
export const DialogClose = DialogPrimitive.Close

/** Bottom sheet on phones, centred dialog from 640px (docs/ui-guide.md, Responsive). */
export function DialogContent({ className, ...props }: ComponentProps<typeof DialogPrimitive.Popup>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm transition-opacity duration-[320ms] data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
      <DialogPrimitive.Popup
        className={cn(
          'fixed inset-x-0 bottom-0 z-50 max-h-[90dvh] overflow-y-auto rounded-t-2xl border border-border bg-popover p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] text-popover-foreground shadow-xl outline-none',
          'sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[min(560px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:pb-5',
          'transition-[opacity,scale] duration-[320ms] ease-out data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 motion-safe:data-[starting-style]:scale-95',
          className
        )}
        {...props}
      />
    </DialogPrimitive.Portal>
  )
}
