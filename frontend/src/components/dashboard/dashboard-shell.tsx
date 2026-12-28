'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useLayoutEffect, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import {
  LogOut,
  Ellipsis,
  Moon,
  ChevronsLeft,
  ChevronsRight,
  Sun,
  type LucideIcon,
} from 'lucide-react'

import { RoleSwitcher } from '@/components/auth/role-switcher'
import { LanguageSwitcher } from '@/components/language-switcher'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { useTheme } from '@/components/theme-provider'
import { useAuth } from '@/lib/auth-context'
import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'

export type DashboardRole = 'student' | 'advisor' | 'mentor' | 'staff' | 'admin'

export type DashboardNavigationItem = {
  id: string
  label: { en: string; th: string }
  icon: LucideIcon
  /** Screens that share this entry, shown as tabs above the page. */
  children?: { id: string; label: { en: string; th: string } }[]
}

const screenIds = (items: DashboardNavigationItem[]) =>
  items.flatMap((item) => item.children?.map((child) => child.id) ?? [item.id])

const SIDEBAR_STORAGE_KEY = 'cis_cwie_sidebar'
const TAB_PARAM = 'tab'

const roleLabels: Record<DashboardRole, { en: string; th: string }> = {
  student: { en: 'Student workspace', th: 'พื้นที่นักศึกษา' },
  advisor: { en: 'Advisor workspace', th: 'พื้นที่อาจารย์ที่ปรึกษา' },
  mentor: { en: 'Mentor workspace', th: 'พื้นที่พี่เลี้ยง' },
  staff: { en: 'Department staff', th: 'เจ้าหน้าที่ภาควิชา' },
  admin: { en: 'Admin Control Panel', th: 'ศูนย์ควบคุมผู้ดูแล' },
}

/**
 * Mirrors the active module in `?tab=` so reload, back/forward and shared links
 * keep the user's place. The first module is the default and has no parameter.
 */
function useTabInUrl(
  navigation: DashboardNavigationItem[],
  activeItemId: string | null,
  onItemChange: (id: string) => void
) {
  const defaultId = navigation[0]?.id
  const latest = useRef({ navigation, activeItemId, onItemChange })
  useLayoutEffect(() => {
    latest.current = { navigation, activeItemId, onItemChange }
  })
  const previousId = useRef(activeItemId)

  useEffect(() => {
    const applyUrl = () => {
      const { navigation: items, activeItemId: current, onItemChange: change } = latest.current
      if (current === null) return
      const ids = screenIds(items)
      const requested = new URLSearchParams(window.location.search).get(TAB_PARAM)
      change(requested && ids.includes(requested) ? requested : ids[0])
    }

    applyUrl()
    window.addEventListener('popstate', applyUrl)
    return () => window.removeEventListener('popstate', applyUrl)
  }, [])

  useEffect(() => {
    if (activeItemId === null || previousId.current === activeItemId) return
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
}: {
  role: DashboardRole
  children: ReactNode
  navigation: DashboardNavigationItem[]
  /** null on a page that is not one of the sidebar screens (the profile page). */
  activeItemId: string | null
  onItemChange: (id: string) => void
  /** Kept so existing callers compile; the guide's top bar shows no title or e-mail. */
  headerTitle?: string
  headerMeta?: string
}) {
  const { user, logout } = useAuth()
  const { language } = useLanguage()
  const { theme, toggleTheme } = useTheme()
  const [moreOpen, setMoreOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  // off until the saved sidebar state is applied, so a collapsed rail does not animate shut on load
  const [animate, setAnimate] = useState(false)
  const isThai = language === 'th'

  useTabInUrl(navigation, activeItemId, onItemChange)

  const group = navigation.find((item) => item.children?.some((child) => child.id === activeItemId))

  const moveTab = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step || !group?.children) return
    event.preventDefault()
    const count = group.children.length
    const current = group.children.findIndex((child) => child.id === activeItemId)
    const next = (current + step + count) % count
    onItemChange(group.children[next].id)
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }

  const tabList = useRef<HTMLDivElement>(null)
  useEffect(() => {
    tabList.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [activeItemId])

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

  // The sheet belongs to the phone layout only.
  useEffect(() => {
    if (!moreOpen) return
    const wide = window.matchMedia('(min-width: 768px)')
    const close = () => {
      if (wide.matches) setMoreOpen(false)
    }
    wide.addEventListener('change', close)
    return () => wide.removeEventListener('change', close)
  }, [moreOpen])

  const handleLogout = async () => {
    await logout()
    window.location.assign('/login')
  }

  const displayRole = roleLabels[role][language]
  const initial = (user?.email ?? '?').charAt(0).toUpperCase()
  const collapseLabel = collapsed
    ? isThai ? 'ขยายแถบเมนู' : 'Expand sidebar'
    : isThai ? 'พับแถบเมนู' : 'Collapse sidebar'
  const isActive = (item: DashboardNavigationItem) =>
    item.children ? item === group : activeItemId === item.id
  const open = (item: DashboardNavigationItem) => {
    onItemChange(item.children?.[0].id ?? item.id)
    setMoreOpen(false)
  }

  // docs/ui-guide.html phone menu: the first entries of the role, then "เพิ่มเติม". The
  // fourth place follows the current screen; the mentor's menu has three in the guide.
  const primaryCount = role === 'mentor' ? 3 : 4
  const activeEntry = navigation.find(isActive)
  let primary = navigation.slice(0, primaryCount)
  if (primaryCount === 4 && activeEntry && !primary.includes(activeEntry)) {
    primary = [...navigation.slice(0, 3), activeEntry]
  }
  const more = navigation.filter((item) => !primary.includes(item))

  const row = (item: DashboardNavigationItem, rail: boolean) => {
    const Icon = item.icon
    const active = isActive(item)
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => open(item)}
        aria-current={active ? 'page' : undefined}
        title={rail ? item.label[language] : undefined}
        className={cn(
          'flex min-h-10 w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-[background-color,color,translate] duration-200 pointer-coarse:min-h-11',
          active
            ? 'bg-primary-soft font-semibold text-primary-text'
            : 'text-foreground hover:translate-x-0.5 hover:bg-muted',
          rail && 'md:justify-center md:px-0',
          rail && !collapsed && 'lg:justify-start lg:px-2.5'
        )}
      >
        <Icon className="size-[18px] shrink-0" />
        <span className={cn('truncate', rail && 'md:sr-only', rail && !collapsed && 'lg:not-sr-only')}>
          {item.label[language]}
        </span>
      </button>
    )
  }

  const tab = 'flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 py-1.5 text-center text-[11px] leading-tight transition-colors duration-150'

  const iconButton =
    'grid size-[34px] shrink-0 place-items-center rounded-[10px] border border-border bg-card text-foreground transition-colors duration-150 hover:bg-muted active:scale-[0.97]'

  return (
    <div data-dashboard className="min-h-screen bg-surface text-foreground">
      <aside
        id="dashboard-sidebar"
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden w-14 flex-col border-r border-border bg-card motion-reduce:transition-none md:flex',
          animate && 'transition-[width] duration-200 ease-out',
          !collapsed && 'lg:w-[236px]'
        )}
      >
        <div
          className={cn(
            'flex h-16 shrink-0 items-center justify-center border-b border-border px-1',
            !collapsed && 'lg:justify-between lg:px-2'
          )}
        >
          {/* tablet rail: the mark only */}
          <Link href="/" aria-label="CIS CWIE Hub home" className="hidden rounded-md md:block lg:hidden">
            <Image src="/cis-kmutnb-logo.png" alt="" width={68} height={48} className="h-auto w-10 object-contain" />
          </Link>
          <Link
            href="/"
            className={cn('hidden min-w-0 items-center gap-2 rounded-md', !collapsed && 'lg:flex')}
            aria-label="CIS CWIE Hub home"
          >
            <Image
              src="/cis-kmutnb-logo.png"
              alt="Official CIS KMUTNB logo"
              width={68}
              height={48}
              className="h-8 w-auto object-contain"
              priority
            />
            <span className="min-w-0 border-l border-border pl-2">
              <strong className="block truncate font-display text-sm tracking-tight text-foreground">
                CIS CWIE Hub
              </strong>
              <span className="block truncate text-xs text-muted-foreground">{displayRole}</span>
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
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto p-2 lg:p-3" aria-label="Dashboard navigation">
          {navigation.map((item) => row(item, true))}
        </nav>
      </aside>

      <div
        className={cn(
          'motion-reduce:transition-none md:pl-14',
          animate && 'transition-[padding] duration-200 ease-out',
          !collapsed && 'lg:pl-[236px]'
        )}
      >
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-card px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/" aria-label="CIS CWIE Hub home" className="shrink-0 md:hidden">
              <Image
                src="/cis-kmutnb-logo.png"
                alt=""
                width={68}
                height={48}
                className="h-8 w-auto object-contain"
              />
            </Link>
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

        <main className="mx-auto w-full max-w-[1480px] px-4 pb-24 pt-6 sm:px-6 md:pb-6 lg:px-8 lg:py-8">
          {group?.children ? (
            <div
              ref={tabList}
              role="tablist"
              aria-label={group.label[language]}
              onKeyDown={moveTab}
              className="mb-5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-muted p-1 scroll-px-1"
            >
              {group.children.map((child) => {
                const selected = child.id === activeItemId
                return (
                  <button
                    key={child.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => onItemChange(child.id)}
                    className={cn(
                      'min-h-9 shrink-0 rounded-[9px] px-2.5 py-1.5 sm:px-3.5 text-sm font-semibold transition-colors duration-200 pointer-coarse:min-h-11',
                      selected
                        ? 'bg-card text-primary-text shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {child.label[language]}
                  </button>
                )
              })}
            </div>
          ) : null}
          <div key={activeItemId} className="dashboard-enter">
            {children}
          </div>
        </main>
      </div>

      <nav
        data-bottom-nav
        aria-label={isThai ? 'เมนูหลัก' : 'Main menu'}
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-card px-1 pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {primary.map((item) => {
          const Icon = item.icon
          const active = isActive(item)
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => open(item)}
              aria-current={active ? 'page' : undefined}
              className={cn(tab, active ? 'font-semibold text-primary-text' : 'text-muted-foreground')}
            >
              <Icon className="size-[18px] shrink-0" aria-hidden />
              {item.label[language]}
            </button>
          )
        })}
        {more.length > 0 ? (
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            className={cn(
              tab,
              activeEntry && more.includes(activeEntry) ? 'font-semibold text-primary-text' : 'text-muted-foreground'
            )}
          >
            <Ellipsis className="size-[18px] shrink-0" aria-hidden />
            {isThai ? 'เพิ่มเติม' : 'More'}
          </button>
        ) : null}
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          className="inset-x-0 bottom-0 top-auto h-auto max-h-[90dvh] w-full gap-1 rounded-t-2xl border-l-0 border-t pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-2 data-[ending-style]:translate-x-0 data-[ending-style]:translate-y-full data-[starting-style]:translate-x-0 data-[starting-style]:translate-y-full motion-reduce:data-[ending-style]:translate-y-0 motion-reduce:data-[starting-style]:translate-y-0"
        >
          <span aria-hidden className="mx-auto h-1 w-10 shrink-0 rounded-full bg-border" />
          <SheetTitle className="px-2.5 py-1 text-sm font-semibold text-muted-foreground">
            {isThai ? 'เพิ่มเติม' : 'More'}
          </SheetTitle>
          {more.map((item) => row(item, false))}
        </SheetContent>
      </Sheet>
    </div>
  )
}
