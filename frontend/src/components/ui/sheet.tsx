'use client'

import type { ComponentProps } from 'react'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { cn } from '@/lib/utils'

export const Sheet = DialogPrimitive.Root
export const SheetTrigger = DialogPrimitive.Trigger
export const SheetTitle = DialogPrimitive.Title
export const SheetClose = DialogPrimitive.Close

/** A panel that slides in from the right. */
export function SheetContent({ className, ...props }: ComponentProps<typeof DialogPrimitive.Popup>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/50 transition-opacity duration-[220ms] data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
      <DialogPrimitive.Popup
        className={cn(
          'fixed inset-y-0 right-0 z-50 flex h-dvh w-[min(20rem,calc(100vw-3rem))] flex-col gap-2 overflow-y-auto border-l border-border bg-popover p-4 pt-[calc(env(safe-area-inset-top)+1rem)] text-popover-foreground shadow-xl outline-none',
          'transition-[translate,opacity] duration-[220ms] ease-out data-[ending-style]:translate-x-full data-[starting-style]:translate-x-full motion-reduce:data-[ending-style]:translate-x-0 motion-reduce:data-[starting-style]:translate-x-0 motion-reduce:data-[ending-style]:opacity-0 motion-reduce:data-[starting-style]:opacity-0',
          className
        )}
        {...props}
      />
    </DialogPrimitive.Portal>
  )
}
