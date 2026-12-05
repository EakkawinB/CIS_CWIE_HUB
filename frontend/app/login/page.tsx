'use client'

import { LoginCard } from '@/components/login-card'
import { LoginPageSidebar } from '@/components/login-page-sidebar'
import { LoadingScreen } from '@/components/loading-screen'
import { LanguageSwitcher } from '@/components/language-switcher'
import { LanguageProvider } from '@/lib/language-context'
import Image from 'next/image'
import { useEffect, useState } from 'react'

export default function LoginPage() {
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    // Simulate loading time
    const timer = setTimeout(() => setIsLoading(false), 800)
    return () => clearTimeout(timer)
  }, [])

  if (isLoading) {
    return <LoadingScreen onComplete={() => setIsLoading(false)} />
  }

  return (
    <LanguageProvider>
      <main className="min-h-screen bg-surface">
        <div className="grid min-h-screen lg:grid-cols-2">
          {/* Language Switcher - Top Right */}
          <div className="fixed top-5 right-5 z-50">
            <LanguageSwitcher />
          </div>
          {/* Left Section - Branding and Benefits (Desktop Only) */}
          <LoginPageSidebar />

          {/* Right Section - Login Card */}
          <section className="relative flex flex-col items-center justify-center px-5 py-10">
            {/* Soft glow from the existing brand palette, behind the card */}
            <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
              <div className="absolute -top-24 -right-16 size-80 rounded-full bg-secondary/10 blur-3xl" />
              <div className="absolute bottom-0 -left-20 size-80 rounded-full bg-primary/10 blur-3xl" />
            </div>

            {/* Compact brand for small screens: the sidebar is desktop only */}
            <div className="mb-6 flex items-center gap-3 lg:hidden">
              <Image
                src="/cis-kmutnb-logo.png"
                alt="Official CIS KMUTNB logo"
                width={76}
                height={54}
                className="h-12 w-auto object-contain"
                priority
              />
              <span className="border-l border-border pl-3">
                <strong className="block text-sm">CIS CWIE Hub</strong>
                <span className="block text-xs text-muted-foreground">KMUTNB</span>
              </span>
            </div>

            <LoginCard />
          </section>
        </div>
      </main>
    </LanguageProvider>
  )
}