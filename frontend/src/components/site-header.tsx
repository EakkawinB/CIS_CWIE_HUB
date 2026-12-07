'use client'

import Image from 'next/image'
import Link from 'next/link'
import { Bell, Menu, Moon, Sun, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLanguage } from '@/lib/language-context'
import { getTranslation } from '@/lib/translations'
import { LanguageSwitcher } from './language-switcher'
import { useTheme } from './theme-provider'

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const { language } = useLanguage()
  const { theme, toggleTheme } = useTheme()
  const t = getTranslation(language)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Close the drawer when the viewport grows back to desktop
  useEffect(() => {
    if (!menuOpen) return
    const onResize = () => {
      if (window.innerWidth >= 1024) setMenuOpen(false)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [menuOpen])

  const links = [
    { href: '#announcements', label: t.nav.announcements },
    { href: '#eligibility', label: t.nav.eligibility },
    { href: '#workflow', label: t.nav.workflow },
    { href: '#faq', label: t.nav.faq },
  ]

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-colors ${
        scrolled || menuOpen ? 'border-b bg-background/95' : 'bg-transparent'
      }`}
    >
      <nav
        className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 lg:px-8"
        aria-label="Main navigation"
      >
        {/* Logo */}
        <Link href="/" className="flex items-center gap-3" aria-label="CIS CWIE Hub home">
          <Image
            src="/cis-kmutnb-logo.png"
            alt="Official CIS KMUTNB logo"
            width={76}
            height={54}
            className="h-12 w-auto object-contain"
            priority
          />
          <span className="hidden border-l pl-3 sm:block">
            <strong className="block text-sm tracking-tight">CIS CWIE Hub</strong>
            <span className="block text-xs text-muted-foreground">
              {t.siteHeader.cooperative}
            </span>
          </span>
        </Link>

        {/* Navigation Links */}
        <div className="hidden items-center gap-6 text-sm font-medium lg:flex">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="whitespace-nowrap transition-colors hover:text-primary"
            >
              {link.label}
            </a>
          ))}
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          {/* Language Switcher */}
          <LanguageSwitcher />

          {/* Theme toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-lg p-2 transition-colors hover:bg-accent"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>

          {/* Notifications */}
          <button
            className="rounded-lg p-2 transition-colors hover:bg-accent"
            aria-label="Notifications"
          >
            <Bell className="size-4" />
          </button>

          {/* Status */}
          <span className="hidden items-center gap-2 text-xs text-muted-foreground md:flex">
            <i className="size-2 rounded-full bg-secondary" /> {t.nav.guest}
          </span>

          {/* Register + Login */}
          <Link
            href="/login?mode=register"
            className="hidden rounded-lg border border-border px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-surface sm:inline-flex"
          >
            {t.nav.register}
          </Link>
          <Link
            href="/login"
            className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:opacity-90"
          >
            {t.nav.login}
          </Link>

          {/* Mobile Menu */}
          <button
            className="rounded-lg p-2 transition-colors hover:bg-accent lg:hidden"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </nav>

      {/* Mobile drawer */}
      {menuOpen && (
        <div className="border-t bg-background/95 lg:hidden">
          <div className="mx-auto flex max-w-7xl flex-col gap-1 px-5 py-4">
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium transition-colors hover:bg-surface"
              >
                {link.label}
              </a>
            ))}
            <Link
              href="/login?mode=register"
              onClick={() => setMenuOpen(false)}
              className="mt-2 rounded-lg border border-border px-3 py-2.5 text-center text-sm font-semibold"
            >
              {t.nav.register}
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              className="mt-2 flex items-center justify-between rounded-lg border border-border px-3 py-2.5 text-sm font-semibold"
            >
              <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
          </div>
        </div>
      )}
    </header>
  )
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <Image
        src="/cis-kmutnb-logo.png"
        alt="Official CIS KMUTNB logo"
        width={compact ? 72 : 120}
        height={compact ? 50 : 86}
        className="h-auto w-auto object-contain"
      />
      <div>
        <strong className="block text-lg">CIS CWIE Hub</strong>
        <span className="text-xs text-muted-foreground">KMUTNB</span>
      </div>
    </div>
  )
}
