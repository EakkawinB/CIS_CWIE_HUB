'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState, useSyncExternalStore, type MouseEvent } from 'react'
import { motion, useScroll } from 'motion/react'
import { LogIn, Menu, Moon, Sun, X } from 'lucide-react'
import { LanguageSwitcher } from '@/components/language-switcher'
import { useTheme } from '@/components/theme-provider'
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useAuth } from '@/lib/auth-context'
import { homeRouteForRole } from '@/lib/rbac'
import { cn } from '@/lib/utils'
import { switchThemeFrom, useSectionInk } from './motion'
import { EntryLinks, primaryButton, useLandingCopy } from './shared'

const GLASS_AFTER_PX = 80

function subscribeToScroll(onChange: () => void) {
  window.addEventListener('scroll', onChange, { passive: true })
  return () => window.removeEventListener('scroll', onChange)
}

const iconButton = 'grid size-11 place-items-center rounded-lg hover:bg-muted'
// The guide's theme button: 44px, rounded 10, glass fill and a light edge.
const themeButton = 'landing-glass grid size-11 place-items-center rounded-[10px] border transition-transform duration-150 active:scale-[0.97]'

export function Navbar() {
  const { t } = useLandingCopy()
  const { theme, toggleTheme } = useTheme()
  const { user, isAuthenticated } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const scrolled = useSyncExternalStore(
    subscribeToScroll,
    () => window.scrollY > GLASS_AFTER_PX,
    () => false
  )
  const { scrollYProgress } = useScroll()

  const { list, ink } = useSectionInk(t)

  const links = (
    [
      ['what', 'about'],
      ['roles', 'roles'],
      ['steps', 'steps'],
      ['positions', 'positions'],
      ['eligibility', 'eligibility'],
      ['faq', 'faq'],
    ] as const
  ).map(([id, label]) => ({ href: `#${id}`, label: t.nav[label] }))

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-40 border-b pt-[env(safe-area-inset-top)] transition-colors duration-200',
        scrolled ? 'landing-glass' : 'border-transparent'
      )}
    >
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6 lg:h-[72px] lg:px-8">
        <Link href="/" className="flex min-h-11 items-center gap-2" aria-label="CIS CWIE Hub">
          <Image src="/cis-kmutnb-logo.png" alt="" width={76} height={54} className="h-9 w-auto object-contain" priority />
          <strong className="hidden whitespace-nowrap text-base text-primary-text sm:block">CIS CWIE Hub</strong>
        </Link>

        <div ref={list} className="relative hidden items-center gap-1 lg:flex">
          {links.map((link) => (
            <a key={link.href} href={link.href} className="grid min-h-11 place-items-center whitespace-nowrap rounded-[8px] px-2.5 text-sm transition-colors duration-150 hover:bg-[var(--glass)] hover:text-primary-text">
              {link.label}
            </a>
          ))}
          <span
            aria-hidden
            data-nav-ink
            className="nav-ink"
            style={ink ? { opacity: 1, transform: `translateX(${ink.x}px) scaleX(${ink.width / 100})` } : undefined}
          />
        </div>

        <div className="flex items-center gap-1.5">
          <LanguageSwitcher variant="text" />
          <button type="button" onClick={(event: MouseEvent<HTMLButtonElement>) => switchThemeFrom(event.currentTarget, toggleTheme)} className={themeButton} aria-label={theme === 'dark' ? t.nav.light : t.nav.dark}>
            {theme === 'dark' ? <Sun className="size-[18px]" aria-hidden /> : <Moon className="size-[18px]" aria-hidden />}
          </button>
          <Link
            href={isAuthenticated && user ? homeRouteForRole(user.role) : '/login'}
            className={cn(primaryButton, 'light-sweep whitespace-nowrap px-3')}
          >
            <LogIn className="size-[18px]" aria-hidden />
            {isAuthenticated ? t.nav.dashboard : t.nav.signIn}
          </Link>

          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger className={cn(iconButton, 'lg:hidden')} aria-label={t.nav.menu}>
              <Menu className="size-5" aria-hidden />
            </SheetTrigger>
            <SheetContent>
              <div className="flex items-center justify-between">
                <SheetTitle className="font-semibold">{t.nav.menu}</SheetTitle>
                <SheetClose className={iconButton} aria-label={t.nav.close}>
                  <X className="size-5" aria-hidden />
                </SheetClose>
              </div>
              {links.map((link) => (
                <a key={link.href} href={link.href} onClick={() => setMenuOpen(false)} className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium hover:bg-muted">
                  {link.label}
                </a>
              ))}
              <EntryLinks className="mt-3 sm:flex-col" />
            </SheetContent>
          </Sheet>
        </div>
      </nav>
      <motion.div aria-hidden className="h-0.5 origin-left bg-primary motion-reduce:hidden" style={{ scaleX: scrollYProgress }} />
    </header>
  )
}
