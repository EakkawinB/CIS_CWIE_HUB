'use client'

import Image from 'next/image'
import Link from 'next/link'
import { MotionConfig } from 'motion/react'
import { ArrowLeft, Moon, Sun } from 'lucide-react'
import { AuthCard } from '@/components/auth/auth-card'
import { CursorLight } from '@/components/landing/pointer-effects'
import { LanguageSwitcher } from '@/components/language-switcher'
import { ThemeProvider, useTheme } from '@/components/theme-provider'
import { authCopy } from '@/lib/copy/auth'
import { useLanguage } from '@/lib/language-context'

function TopBar() {
  const { language } = useLanguage()
  const { theme, toggleTheme } = useTheme()
  const t = authCopy[language]

  return (
    <header className="flex items-center justify-between gap-2 px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] sm:px-6">
      <Link href="/" className="flex min-h-11 items-center gap-2 text-sm font-semibold">
        <ArrowLeft className="size-4" aria-hidden />
        <span className="max-[359px]:sr-only">{t.backHome}</span>
      </Link>
      <div className="flex items-center gap-1">
        <LanguageSwitcher />
        <button type="button" onClick={toggleTheme} className="grid size-11 place-items-center rounded-lg hover:bg-muted" aria-label={theme === 'dark' ? t.light : t.dark}>
          {theme === 'dark' ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
        </button>
      </div>
    </header>
  )
}

export default function LoginPage() {
  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <div className="relative isolate flex min-h-dvh flex-col overflow-x-clip">
          <div aria-hidden className="landing-bg">
            {/* The landing page's light that follows the mouse (Night, 2026-12-17). */}
            <CursorLight />
          </div>
          <TopBar />
          <main className="flex flex-1 flex-col items-center justify-center gap-5 px-4 py-6">
            <div className="flex items-center gap-3">
              <Image src="/cis-kmutnb-logo.png" alt="" width={76} height={54} className="h-12 w-auto object-contain" priority />
              <strong className="border-l border-border pl-3">CIS CWIE Hub</strong>
            </div>
            <AuthCard />
          </main>
        </div>
      </MotionConfig>
    </ThemeProvider>
  )
}
