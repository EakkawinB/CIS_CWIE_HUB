'use client'

import { Timer } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useAuth } from '@/lib/auth-context'
import { useLanguage } from '@/lib/language-context'

const TEXT = {
  th: { title: 'เซสชันหมดอายุ', body: 'เข้าสู่ระบบอีกครั้งเพื่อทำต่อ งานร่างยังอยู่', action: 'เข้าสู่ระบบอีกครั้ง' },
  en: { title: 'Session expired', body: 'Sign in again to continue. Your drafts are kept', action: 'Sign in again' },
}

/**
 * Blocking popup for a call that answered 401 while the person was signed in
 * (docs/ui-guide.html, "เซสชันหมดอายุ"). It cannot be dismissed: the only way
 * on is to sign in again, and the page they were on is passed along.
 */
export function SessionExpiredPopup() {
  const { sessionExpired, clearExpired } = useAuth()
  const { language } = useLanguage()
  const t = TEXT[language]

  const signInAgain = () => {
    const here = `${window.location.pathname}${window.location.search}`
    clearExpired()
    window.location.assign(`/login?redirect=${encodeURIComponent(here)}`)
  }

  return (
    <Dialog open={sessionExpired}>
      <DialogContent className="sm:w-[min(300px,calc(100vw-2rem))]">
        <div className="flex flex-col items-center gap-2 py-2 text-center">
          <span aria-hidden className="grid size-11 place-items-center rounded-full bg-warning-bg text-warning">
            <Timer className="size-5" strokeWidth={1.75} />
          </span>
          <DialogTitle className="text-sm font-semibold">{t.title}</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">{t.body}</DialogDescription>
          <button
            type="button"
            onClick={signInAgain}
            className="mt-2 min-h-11 w-full rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground"
          >
            {t.action}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
