'use client'

import { Toast } from '@base-ui/react/toast'
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'

type Tone = 'success' | 'info' | 'error'

const manager = Toast.createToastManager()

// docs/ui-guide.md: success and info close after 4s, errors stay until closed.
const CLOSE_AFTER_MS = 4000

function show(tone: Tone, message: string) {
  manager.add({
    // Repeating a message refreshes it instead of stacking a copy.
    id: `${tone}:${message}`,
    title: message,
    type: tone,
    timeout: tone === 'error' ? 0 : CLOSE_AFTER_MS,
    priority: tone === 'error' ? 'high' : 'low',
  })
}

/** Callable from anywhere on the client; <Toaster /> renders them. */
export const toast = {
  success: (message: string) => show('success', message),
  info: (message: string) => show('info', message),
  error: (message: string) => show('error', message),
}

const TONE_STYLE = {
  success: { Icon: CircleCheck, colour: 'text-success' },
  info: { Icon: Info, colour: 'text-info' },
  error: { Icon: CircleAlert, colour: 'text-destructive' },
} as const

function ToastList() {
  const { toasts } = Toast.useToastManager()
  const { language } = useLanguage()

  return toasts.map((item) => {
    const { Icon, colour } = TONE_STYLE[(item.type as Tone) ?? 'info']
    return (
      <Toast.Root
        key={item.id}
        toast={item}
        className="pointer-events-auto w-full max-w-[380px] rounded-lg border border-border bg-popover text-popover-foreground shadow-lg transition-[opacity,translate] duration-[320ms] ease-out data-[ending-style]:translate-y-2 data-[ending-style]:opacity-0 data-[limited]:hidden data-[starting-style]:translate-y-2 data-[starting-style]:opacity-0 motion-reduce:translate-y-0"
      >
        <Toast.Content className="flex items-start gap-3 py-2 pl-4 pr-2">
          <Icon className={cn('mt-3 size-5 shrink-0', colour)} aria-hidden />
          <Toast.Title className="min-w-0 flex-1 py-2.5 text-sm font-medium [overflow-wrap:anywhere]" />
          <Toast.Close
            aria-label={language === 'th' ? 'ปิด' : 'Close'}
            className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
          >
            <X className="size-4" aria-hidden />
          </Toast.Close>
        </Toast.Content>
      </Toast.Root>
    )
  })
}

export function Toaster() {
  return (
    <Toast.Provider toastManager={manager} limit={3}>
      <Toast.Portal>
        {/* phones: bottom centre above the bottom bar; wider: bottom right */}
        <Toast.Viewport className="pointer-events-none fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+var(--bottom-nav,0px)+1rem)] z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-4 sm:w-[380px] sm:items-end">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  )
}
