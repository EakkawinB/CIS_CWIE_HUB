'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useLayoutEffect, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  LogOut,
  Menu,
  Moon,
  ChevronsLeft,
  ChevronsRight,
  Sun,
  X,
  type LucideIcon,
} from 'lucide-react'

import { RoleSwitcher } from '@/components/auth/role-switcher'
import { LanguageSwitcher } from '@/components/language-switcher'
import { useTheme } from '@/components/theme-provider'
import { useAuth } from '@/lib/auth-context'
import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'

export type DashboardRole = 'student' | 'advisor' | 'mentor' | 'staff' | 'admin'

export type DashboardNavigationItem = {
  id: string
  label: { en: string; th: string }
  icon: LucideIcon
}

const SIDEBAR_STORAGE_KEY = 'cis_cwie_sidebar'
const TAB_PARAM = 'tab'

const roleLabels: Record<DashboardRole, { en: string; th: string }> = {
  student: { en: 'Student workspace', th: 'พื้นที่นักศึกษา' },
  advisor: { en: 'Advisor workspace', th: 'พื้นที่อาจารย์ที่ปรึกษา' },
  mentor: { en: 'Mentor workspace', th: 'พื้นที่พี่เลี้ยง' },
  staff: { en: 'Staff workspace', th: 'พื้นที่เจ้าหน้าที่' },
  admin: { en: 'Administration', th: 'การบริหารระบบ' },
}

/**
 * Mirrors the active module in `?tab=` so reload, back/forward and shared links
 * keep the user's place. The first module is the default and has no parameter.
 */
function useTabInUrl(
  navigation: DashboardNavigationItem[],
  activeItemId: string,
  onItemChange: (id: string) => void
) {
  const defaultId = navigation[0]?.id
  const latest = useRef({ navigation, onItemChange })
  useLayoutEffect(() => {
    latest.current = { navigation, onItemChange }
  })
  const previousId = useRef(activeItemId)

  useEffect(() => {
    const applyUrl = () => {
      const { navigation: items, onItemChange: change } = latest.current
      const requested = new URLSearchParams(window.location.search).get(TAB_PARAM)
      const match = items.find((item) => item.id === requested)
      change(match ? match.id : items[0].id)
    }

    applyUrl()
    window.addEventListener('popstate', applyUrl)
    return () => window.removeEventListener('popstate', applyUrl)
  }, [])

  useEffect(() => {
    if (previousId.current === activeItemId) return
    previousId.current = activeItemId

    const url = new URL(window.location.href)
    const target = activeItemId === defaultId ? null : activeItemId
    if (url.searchParams.get(TAB_PARAM) === target) return

    if (target) url.searchParams.set(TAB_PARAM, target)
    else url.searchParams.delete(TAB_PARAM)
    window.history.pushState(null, '', url)
  }, [activeItemId, defaultId])
}

export function DashboardShell({
  role,
  children,
  navigation,
  activeItemId,
  onItemChange,
  brandCaption,
}: {
  role: DashboardRole
  children: ReactNode
  navigation: DashboardNavigationItem[]
  activeItemId: string
  onItemChange: (id: string) => void
  /** Kept so existing callers compile; the guide's top bar shows no title or e-mail. */
  headerTitle?: string
  headerMeta?: string
  brandCaption?: string
}) {
  const { user, logout } = useAuth()
  const { language } = useLanguage()
  const { theme, toggleTheme } = useTheme()
  const [menuOpen, setMenuOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  // off until the saved sidebar state is applied, so a collapsed rail does not animate shut on load
  const [animate, setAnimate] = useState(false)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const isThai = language === 'th'

  useTabInUrl(navigation, activeItemId, onItemChange)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the saved sidebar state after mount to avoid a hydration mismatch; revisit in module 2 (role switcher)
    setCollapsed(window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'collapsed')
    const timer = window.setTimeout(() => setAnimate(true), 50)
    return () => window.clearTimeout(timer)
  }, [])

  const toggleCollapsed = () => {
    const next = !collapsed
    setCollapsed(next)
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? 'collapsed' : 'expanded')
  }

  // Mobile drawer: focus moves in, Escape closes, focus returns to the opener.
  useEffect(() => {
    if (!menuOpen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const menuButton = menuButtonRef.current
    const focusTimer = window.setTimeout(() => closeButtonRef.current?.focus(), 50)

    const desktop = window.matchMedia('(min-width: 1024px)')
    const closeOnDesktop = () => {
      if (desktop.matches) setMenuOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }

    desktop.addEventListener('change', closeOnDesktop)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      window.clearTimeout(focusTimer)
      desktop.removeEventListener('change', closeOnDesktop)
      document.removeEventListener('keydown', closeOnEscape)
      document.body.style.overflow = previousOverflow
      // after React has removed `inert` from the page behind the drawer
      window.setTimeout(() => menuButton?.focus(), 0)
    }
  }, [menuOpen])

  const closeMenu = () => setMenuOpen(false)

  const handleLogout = async () => {
    await logout()
    window.location.assign('/login')
  }

  const displayRole = roleLabels[role][language]
  const initial = (user?.email ?? '?').charAt(0).toUpperCase()
  const collapseLabel = collapsed
    ? isThai ? 'ขยายแถบเมนู' : 'Expand sidebar'
    : isThai ? 'พับแถบเมนู' : 'Collapse sidebar'
  const iconButton =
    'grid size-[34px] shrink-0 place-items-center rounded-[10px] border border-border bg-card text-foreground transition-colors duration-150 hover:bg-muted active:scale-[0.97]'

  return (
    <div data-dashboard className="min-h-screen bg-surface text-foreground">
      {menuOpen ? (
        <div
          aria-hidden="true"
          className="dashboard-fade fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={closeMenu}
        />
      ) : null}

      <aside
        id="dashboard-sidebar"
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[17rem] flex-col border-r border-border bg-card motion-reduce:transition-none lg:visible lg:translate-x-0',
          animate && 'transition-[translate,width,visibility] duration-200 ease-out',
          menuOpen ? 'visible translate-x-0 shadow-lg lg:shadow-none' : 'invisible -translate-x-full',
          collapsed && 'lg:w-14'
        )}
      >
        <div
          className={cn(
            'flex h-16 shrink-0 items-center justify-between border-b border-border px-4',
            collapsed && 'lg:justify-center lg:px-1'
          )}
        >
          <Link
            href="/"
            className={cn('flex min-w-0 items-center gap-3 rounded-md', collapsed && 'lg:hidden')}
            aria-label="CIS CWIE Hub home"
            onClick={closeMenu}
          >
            <Image
              src="/cis-kmutnb-logo.png"
              alt="Official CIS KMUTNB logo"
              width={68}
              height={48}
              className="h-10 w-auto object-contain"
              priority
            />
            <span className="min-w-0 border-l border-border pl-3">
              <strong className="block truncate font-display text-sm tracking-tight text-foreground">
                CIS CWIE Hub
              </strong>
              <span className="block truncate text-xs text-muted-foreground">
                {brandCaption ?? displayRole}
              </span>
            </span>
          </Link>
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={!collapsed}
            aria-controls="dashboard-sidebar"
            title={collapseLabel}
            aria-label={collapseLabel}
            className="hidden size-7 shrink-0 place-items-center rounded-md border border-border text-foreground transition-colors duration-150 hover:bg-muted lg:grid"
          >
            {collapsed ? <ChevronsRight className="size-4" aria-hidden /> : <ChevronsLeft className="size-4" aria-hidden />}
          </button>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={closeMenu}
            className="grid size-10 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
            aria-label={isThai ? 'ปิดเมนู' : 'Close navigation'}
          >
            <X className="size-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto p-3" aria-label="Dashboard navigation">
          {navigation.map((item) => {
            const Icon = item.icon
            const active = activeItemId === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onItemChange(item.id)
                  closeMenu()
                }}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? item.label[language] : undefined}
                className={cn(
                  'flex min-h-10 w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-[background-color,color,translate] duration-200 pointer-coarse:min-h-11',
                  active
                    ? 'bg-primary-soft font-semibold text-primary-text'
                    : 'text-foreground hover:translate-x-0.5 hover:bg-muted',
                  collapsed && 'lg:justify-center lg:px-0'
                )}
              >
                <Icon className="size-[18px] shrink-0" />
                <span className={cn('truncate', collapsed && 'lg:sr-only')}>
                  {item.label[language]}
                </span>
              </button>
            )
          })}
        </nav>

      </aside>

      <div
        inert={menuOpen}
        className={cn(
          'motion-reduce:transition-none',
          animate && 'transition-[padding] duration-200 ease-out',
          collapsed ? 'lg:pl-14' : 'lg:pl-[17rem]'
        )}
      >
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-card px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMenuOpen(true)}
              className={cn(iconButton, 'lg:hidden')}
              aria-label={isThai ? 'เปิดเมนู' : 'Open navigation'}
              aria-expanded={menuOpen}
              aria-controls="dashboard-sidebar"
            >
              <Menu className="size-5" />
            </button>
            <RoleSwitcher />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <LanguageSwitcher variant="solid" />
            <button
              type="button"
              onClick={toggleTheme}
              className={iconButton}
              aria-label={
                theme === 'dark'
                  ? isThai
                    ? 'เปลี่ยนเป็นโหมดสว่าง'
                    : 'Switch to light mode'
                  : isThai
                    ? 'เปลี่ยนเป็นโหมดมืด'
                    : 'Switch to dark mode'
              }
            >
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
            <Link
              href="/profile"
              aria-label={isThai ? 'โปรไฟล์ของฉัน' : 'My profile'}
              className="grid size-[30px] shrink-0 place-items-center rounded-full bg-primary text-[13px] font-semibold text-primary-foreground transition-opacity duration-150 hover:opacity-90"
            >
              {initial}
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className={cn(iconButton, 'text-muted-foreground hover:text-destructive')}
              aria-label={isThai ? 'ออกจากระบบ' : 'Log out'}
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1480px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div key={activeItemId} className="dashboard-enter">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
