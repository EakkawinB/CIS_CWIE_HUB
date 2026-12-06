'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import {
  BarChart3,
  BriefcaseBusiness,
  Building2,
  ClipboardCheck,
  Database,
  FileCheck2,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Sun,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'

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

const roleNavigation: Record<DashboardRole, DashboardNavigationItem[]> = {
  student: [
    { id: 'overview', label: { en: 'Overview', th: 'ภาพรวม' }, icon: LayoutDashboard },
    { id: 'journey', label: { en: 'Journey pulse', th: 'สถานะการเดินทาง' }, icon: FileCheck2 },
    { id: 'documents', label: { en: 'Documents', th: 'เอกสาร' }, icon: ClipboardCheck },
    { id: 'opportunities', label: { en: 'Opportunities', th: 'โอกาสฝึกงาน' }, icon: BriefcaseBusiness },
  ],
  advisor: [
    { id: 'overview', label: { en: 'Overview', th: 'ภาพรวม' }, icon: LayoutDashboard },
    { id: 'students', label: { en: 'Assigned students', th: 'นักศึกษาที่ดูแล' }, icon: Users },
    { id: 'availability', label: { en: 'Data availability', th: 'สถานะข้อมูล' }, icon: Database },
  ],
  mentor: [
    { id: 'overview', label: { en: 'Overview', th: 'ภาพรวม' }, icon: LayoutDashboard },
    { id: 'profile', label: { en: 'Mentor profile', th: 'ข้อมูลพี่เลี้ยง' }, icon: UserRound },
    { id: 'availability', label: { en: 'Data availability', th: 'สถานะข้อมูล' }, icon: Database },
  ],
  staff: [
    { id: 'overview', label: { en: 'Overview', th: 'ภาพรวม' }, icon: LayoutDashboard },
    { id: 'assignments', label: { en: 'Advisor assignments', th: 'การมอบหมายที่ปรึกษา' }, icon: GraduationCap },
    { id: 'directory', label: { en: 'Company & positions', th: 'บริษัทและตำแหน่ง' }, icon: Building2 },
    { id: 'availability', label: { en: 'Data availability', th: 'สถานะข้อมูล' }, icon: Database },
  ],
  admin: [
    { id: 'overview', label: { en: 'Overview', th: 'ภาพรวม' }, icon: LayoutDashboard },
    { id: 'metrics', label: { en: 'System metrics', th: 'ตัวชี้วัดระบบ' }, icon: BarChart3 },
    { id: 'availability', label: { en: 'Data availability', th: 'สถานะข้อมูล' }, icon: Database },
  ],
}

const roleLabels: Record<DashboardRole, { en: string; th: string }> = {
  student: { en: 'Student workspace', th: 'พื้นที่นักศึกษา' },
  advisor: { en: 'Advisor workspace', th: 'พื้นที่อาจารย์ที่ปรึกษา' },
  mentor: { en: 'Mentor workspace', th: 'พื้นที่พี่เลี้ยง' },
  staff: { en: 'Staff workspace', th: 'พื้นที่เจ้าหน้าที่' },
  admin: { en: 'Administration', th: 'การบริหารระบบ' },
}

export function DashboardShell({
  role,
  children,
  navigation: navigationOverride,
  activeItemId,
  onItemChange,
  headerTitle,
  headerMeta,
  brandCaption,
}: {
  role: DashboardRole
  children: ReactNode
  navigation?: DashboardNavigationItem[]
  activeItemId?: string
  onItemChange?: (id: string) => void
  headerTitle?: string
  headerMeta?: string
  brandCaption?: string
}) {
  const { user, logout } = useAuth()
  const { language } = useLanguage()
  const { theme, toggleTheme } = useTheme()
  const [menuOpen, setMenuOpen] = useState(false)
  const [activeSection, setActiveSection] = useState('overview')
  const isThai = language === 'th'

  useEffect(() => {
    if (onItemChange) return

    const sections = roleNavigation[role]
      .map((item) => document.getElementById(item.id))
      .filter((section): section is HTMLElement => Boolean(section))

    if (!sections.length) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (visible?.target.id) setActiveSection(visible.target.id)
      },
      { rootMargin: '-20% 0px -65% 0px', threshold: [0.05, 0.25, 0.5] }
    )

    sections.forEach((section) => observer.observe(section))
    return () => observer.disconnect()
  }, [role, onItemChange])

  const closeMenu = () => setMenuOpen(false)

  const handleLogout = () => {
    logout()
    window.location.assign('/login')
  }

  const navigation = navigationOverride ?? roleNavigation[role]
  const displayRole = roleLabels[role][language]
  const currentHeaderTitle = headerTitle ?? displayRole
  const currentHeaderMeta =
    headerMeta ?? user?.email ?? (isThai ? 'กำลังตรวจสอบข้อมูลผู้ใช้' : 'Checking account')

  return (
    <div className="min-h-screen bg-surface text-foreground">
      {menuOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-foreground/30 backdrop-blur-sm lg:hidden"
          onClick={closeMenu}
        />
      ) : null}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[17rem] flex-col border-r border-border bg-card/95 shadow-2xl backdrop-blur-xl transition-transform duration-300 lg:translate-x-0 lg:shadow-none',
          menuOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex h-20 items-center justify-between border-b border-border px-5">
          <Link
            href="/"
            className="flex items-center gap-3"
            aria-label="CIS CWIE Hub home"
            onClick={closeMenu}
          >
            <Image
              src="/cis-kmutnb-logo.png"
              alt="Official CIS KMUTNB logo"
              width={68}
              height={48}
              className="h-11 w-auto object-contain"
              priority
            />
            <span className="hidden border-l border-border pl-3 sm:block">
              <strong className="block font-display text-sm tracking-tight text-foreground">
                CIS CWIE Hub
              </strong>
              <span className="mt-0.5 block text-[11px] text-muted-foreground">
                {brandCaption ?? displayRole}
              </span>
            </span>
          </Link>
          <button
            type="button"
            onClick={closeMenu}
            className="rounded-lg p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground lg:hidden"
            aria-label="Close navigation"
          >
            <X className="size-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-4" aria-label="Dashboard navigation">
          <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
            {isThai ? 'เมนูพื้นที่ทำงาน' : 'Workspace'}
          </p>
          {navigation.map((item) => {
            const Icon = item.icon
            const active = activeItemId
              ? activeItemId === item.id
              : activeSection === item.id
            const itemClassName = cn(
              'group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition',
              active
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            )

            if (onItemChange) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onItemChange(item.id)
                    closeMenu()
                  }}
                  className={itemClassName}
                >
                  <Icon className="size-[18px] shrink-0" />
                  <span className="truncate">{item.label[language]}</span>
                  {active ? (
                    <span className="ml-auto size-1.5 rounded-full bg-primary-foreground" />
                  ) : null}
                </button>
              )
            }

            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={closeMenu}
                className={itemClassName}
              >
                <Icon className="size-[18px] shrink-0" />
                <span className="truncate">{item.label[language]}</span>
                {active ? (
                  <span className="ml-auto size-1.5 rounded-full bg-primary-foreground" />
                ) : null}
              </a>
            )
          })}
        </nav>

        <div className="border-t border-border p-4">
          <div className="rounded-2xl bg-muted/55 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
              </span>
              {isThai ? 'เชื่อมต่อ API พร้อมใช้งาน' : 'API connection ready'}
            </div>
            <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
              {isThai
                ? 'ตัวเลขและรายการทั้งหมดมาจากฐานข้อมูลจริง'
                : 'Every metric and record is loaded from the live database.'}
            </p>
          </div>
        </div>
      </aside>

      <div className="lg:pl-[17rem]">
        <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-border bg-background/88 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="grid size-10 place-items-center rounded-xl border border-border bg-card text-foreground transition hover:bg-muted lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="size-5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                {currentHeaderTitle}
              </p>
              <p className="truncate text-sm text-muted-foreground">
                {currentHeaderMeta}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <LanguageSwitcher />
            <button
              type="button"
              onClick={toggleTheme}
              className="grid size-10 place-items-center rounded-xl border border-border bg-card text-foreground transition hover:bg-muted"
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
            <button
              type="button"
              onClick={handleLogout}
              className="grid size-10 place-items-center rounded-xl border border-border bg-card text-muted-foreground transition hover:border-destructive/25 hover:bg-destructive/5 hover:text-destructive"
              aria-label={isThai ? 'ออกจากระบบ' : 'Log out'}
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1480px] px-4 py-7 sm:px-6 sm:py-9 lg:px-8 lg:py-10">
          {children}
        </main>
      </div>
    </div>
  )
}
