'use client'

import { useLanguage } from '@/lib/language-context'

type Lang = 'en' | 'th'

export function LanguageSwitcher() {
  const { language, setLanguage } = useLanguage()

  const handleToggle = () => {
    const next: Lang = language === 'en' ? 'th' : 'en'
    setLanguage(next)
  }

  return (
    <button
      onClick={handleToggle}
      // Fixed width keeps the header row identical in both languages
      className="relative flex w-[4.75rem] items-center rounded-full border border-border bg-muted p-0.5 cursor-pointer"
      aria-label={language === 'en' ? 'Switch to Thai' : 'เปลี่ยนเป็นภาษาอังกฤษ'}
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
    </button>
  )
}
