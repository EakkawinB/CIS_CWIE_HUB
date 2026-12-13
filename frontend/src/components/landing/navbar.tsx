'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState, useSyncExternalStore } from 'react'
import { motion, useScroll } from 'motion/react'
import { Menu, Moon, Sun, X } from 'lucide-react'
import { LanguageSwitcher } from '@/components/language-switcher'
import { useTheme } from '@/components/theme-provider'
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useAuth } from '@/lib/auth-context'
import { homeRouteForRole } from '@/lib/rbac'
import { cn } from '@/lib/utils'
import { EntryLinks, primaryButton, useLandingCopy } from './shared'

const GLASS_AFTER_PX = 80

function subscribeToScroll(onChange: () => void) {
  window.addEventListener('scroll', onChange, { passive: true })
  return () => window.removeEventListener('scroll', onChange)
}

const iconButton = 'grid size-11 place-items-center rounded-lg hover:bg-muted'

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

  const links = (['roles', 'steps', 'positions', 'companies', 'eligibility', 'faq'] as const).map((id) => ({
    href: `#${id}`,
    label: t.nav[id],
  }))

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-40 border-b pt-[env(safe-area-inset-top)] transition-colors duration-200',
        scrolled ? 'glass border-border' : 'border-transparent'
      )}
    >
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
        <Link href="/" className="flex min-h-11 items-center gap-2" aria-label="CIS CWIE Hub">
          <Image src="/cis-kmutnb-logo.png" alt="" width={76} height={54} className="h-9 w-auto object-contain" priority />
          <strong className="hidden whitespace-nowrap text-sm min-[360px]:block">CIS CWIE Hub</strong>
        </Link>

        <div className="hidden items-center gap-1 lg:flex">
          {links.map((link) => (
            <a key={link.href} href={link.href} className="grid min-h-11 place-items-center whitespace-nowrap rounded-lg px-2.5 text-sm font-medium hover:text-primary-text">
              {link.label}
            </a>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <LanguageSwitcher />
          <button type="button" onClick={toggleTheme} className={iconButton} aria-label={theme === 'dark' ? t.nav.light : t.nav.dark}>
            {theme === 'dark' ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
          </button>
          <Link
            href={isAuthenticated && user ? homeRouteForRole(user.role) : '/login'}
            className={cn(primaryButton, 'hidden px-4 md:inline-flex')}
          >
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
