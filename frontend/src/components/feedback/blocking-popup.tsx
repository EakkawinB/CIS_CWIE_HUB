'use client'

import { useEffect, useState } from 'react'
import { CircleAlert, Lock, X } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useLanguage } from '@/lib/language-context'

const SLOW_AFTER_MS = 5000
const FAIL_AFTER_MS = 30000

const TEXT = {
  th: { slow: 'ใช้เวลานานกว่าปกติ', failed: 'ใช้เวลานานเกินไป ลองใหม่อีกครั้ง', retry: 'ลองใหม่', close: 'ปิด' },
  en: { slow: 'This is taking longer than usual', failed: 'It took too long. Please try again', retry: 'Try again', close: 'Close' },
}

export type PopupKind = 'otp' | 'sso'

function WorkingIcon({ kind }: { kind: PopupKind }) {
  if (kind === 'sso') return <Lock className="size-7 motion-safe:animate-pulse" strokeWidth={1.5} />
  return (
    <span className="flex gap-1">
      {[0, 1, 2, 3, 4, 5].map((index) => (
        <span key={index} className="popup-digit size-2 rounded-full bg-current" style={{ animationDelay: `${index * 150}ms` }} />
      ))}
    </span>
  )
}

interface BlockingPopupProps {
  open: boolean
  kind: PopupKind
  message: string
  onRetry: () => void
  onClose: () => void
}

// Mounted only while open, so the timers start over every time.
function PopupBody({ kind, message, onRetry, onClose }: Omit<BlockingPopupProps, 'open'>) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [phase, setPhase] = useState<'working' | 'slow' | 'failed'>('working')

  useEffect(() => {
    const slow = window.setTimeout(() => setPhase('slow'), SLOW_AFTER_MS)
    const failed = window.setTimeout(() => setPhase('failed'), FAIL_AFTER_MS)
    return () => {
      window.clearTimeout(slow)
      window.clearTimeout(failed)
    }
  }, [])

  return (
    <div className="flex flex-col items-center gap-4 py-2 text-center" aria-live="polite">
      {phase === 'failed' && (
        <button type="button" aria-label={t.close} onClick={onClose} className="absolute right-2 top-2 grid size-11 place-items-center rounded-lg hover:bg-muted">
          <X className="size-4" aria-hidden />
        </button>
      )}
      <span aria-hidden className="grid size-16 place-items-center rounded-full bg-primary-soft text-primary-text">
        {phase === 'failed' ? <CircleAlert className="size-7 text-destructive" strokeWidth={1.5} /> : <WorkingIcon kind={kind} />}
      </span>
      <DialogTitle className="text-sm font-semibold">{phase === 'failed' ? t.failed : message}</DialogTitle>
      {phase === 'slow' && <p className="text-xs text-muted-foreground">{t.slow}</p>}
      {phase === 'failed' && (
        <button type="button" onClick={onRetry} className="min-h-11 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground">
          {t.retry}
        </button>
      )}
    </div>
  )
}

/** A wait that blocks the screen. It cannot be dismissed while the job runs. */
export function BlockingPopup({ open, ...rest }: BlockingPopupProps) {
  return (
    <Dialog open={open}>
      <DialogContent className="sm:w-[min(270px,calc(100vw-2rem))]">
        {open && <PopupBody {...rest} />}
      </DialogContent>
    </Dialog>
  )
}
