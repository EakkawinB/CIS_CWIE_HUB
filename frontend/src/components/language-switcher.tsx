'use client'

import { useLanguage } from '@/lib/language-context'

type Lang = 'en' | 'th'

/**
 * `pill` is the landing and sign-in switcher; `solid` is the work-shell one in
 * docs/ui-guide.html (TH and EN side by side, the active one filled).
 */
export function LanguageSwitcher({ variant = 'pill' }: { variant?: 'pill' | 'solid' }) {
  const { language, setLanguage } = useLanguage()

  const handleToggle = () => {
    const next: Lang = language === 'en' ? 'th' : 'en'
    setLanguage(next)
  }

  if (variant === 'solid') {
    const option = (lang: Lang, label: string) => (
      <span
        className={`rounded-lg px-2.5 py-1 text-sm font-semibold transition-[background-color,color] duration-150 ${
          language === lang ? 'bg-primary text-primary-foreground' : 'text-foreground'
        }`}
      >
        {label}
      </span>
    )
    return (
      <button
        type="button"
        onClick={handleToggle}
        className="relative inline-flex cursor-pointer items-center gap-0.5 before:absolute before:inset-x-0 before:-inset-y-2"
      >
        {option('th', 'TH')}
        {option('en', 'EN')}
        <span className="sr-only">{language === 'en' ? 'Switch to Thai' : 'เปลี่ยนเป็นภาษาอังกฤษ'}</span>
      </button>
    )
  }

  return (
    <button
      onClick={handleToggle}
      // Fixed width keeps the header row identical in both languages
      className="relative flex w-[4.75rem] items-center rounded-full border border-border bg-muted p-0.5 cursor-pointer before:absolute before:inset-x-0 before:-inset-y-2"
    >
      {/* sliding thumb */}
      <span
        className={`absolute top-0.5 bottom-0.5 w-[calc(50%-2px)] rounded-full bg-background border border-border shadow-sm transition-all duration-200 ${
          language === 'th' ? 'left-[calc(50%)]' : 'left-0.5'
        }`}
      />

      {/* EN option */}
      <span
        className={`relative z-10 flex flex-1 items-center justify-center rounded-full px-1 py-1.5 text-xs font-semibold transition-colors ${
          language === 'en' ? 'text-foreground' : 'text-muted-foreground'
        }`}
      >
        EN
      </span>

      {/* TH option */}
      <span
        className={`relative z-10 flex flex-1 items-center justify-center rounded-full px-1 py-1.5 text-xs font-semibold transition-colors ${
          language === 'th' ? 'text-foreground' : 'text-muted-foreground'
        }`}
      >
        TH
      </span>
      {/* appended, so the button's name still begins with what is visible */}
      <span className="sr-only">{language === 'en' ? 'Switch to Thai' : 'เปลี่ยนเป็นภาษาอังกฤษ'}</span>
    </button>
  )
}
