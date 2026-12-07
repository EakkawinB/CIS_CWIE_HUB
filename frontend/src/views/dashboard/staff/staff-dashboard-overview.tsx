'use client'

import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  GraduationCap,
  ShieldCheck,
  Users,
} from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DashboardPanel,
  DashboardPanelTitle,
} from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'

import type { StaffTab, StaffWorkspaceData } from './staff-types'

export function StaffDashboardOverview({
  data,
  onNavigate,
}: {
  data: StaffWorkspaceData
  onNavigate: (tab: StaffTab) => void
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const displayName = data.profile
    ? `${data.profile.first_name || ''} ${data.profile.last_name || ''}`.trim()
    : data.authEmail
  const openPositions =
    data.positions?.filter((position) => position.status === 'open').length ?? 0

  const metrics = [
    {
      icon: Building2,
      label: isThai ? 'บริษัทคู่ความร่วมมือ' : 'Partner companies',
      value: data.companies?.length ?? '—',
      detail: isThai ? 'บริษัทที่เปิดให้นักศึกษาสมัคร' : 'Companies open for applications',
    },
    {
      icon: Users,
      label: isThai ? 'นักศึกษาที่มีที่ปรึกษา' : 'Students with advisors',
      value: data.assignments?.length ?? '—',
      detail: isThai ? 'นักศึกษาที่มีอาจารย์ที่ปรึกษาแล้ว' : 'Students with an assigned advisor',
    },
    {
      icon: GraduationCap,
      label: isThai ? 'อาจารย์ที่ปรึกษาที่ใช้งาน' : 'Active advisors',
      value: data.activeAdvisors?.length ?? '—',
      detail: isThai ? 'อาจารย์ที่ปรึกษาที่ใช้งานอยู่' : 'Advisors currently available',
    },
    {
      icon: ClipboardCheck,
      label: isThai ? 'ตำแหน่งที่เปิด' : 'Open positions',
      value: data.positions ? openPositions : '—',
      detail: isThai ? 'ตำแหน่งที่รับสมัครอยู่' : 'Positions currently accepting applications',
    },
  ]

  const moduleCards = [
    {
      tab: 'students' as StaffTab,
      title: isThai ? 'นักศึกษา' : 'Students',
      detail: isThai
        ? 'รายชื่อที่มีสิทธิ์รับคำแนะนำอาจารย์'
        : 'Students visible through advisor assignment workflows.',
    },
    {
      tab: 'companies' as StaffTab,
      title: isThai ? 'บริษัทและตำแหน่ง' : 'Companies & Positions',
      detail: isThai
        ? 'ข้อมูลคู่ความร่วมมือและตำแหน่งฝึกงาน'
        : 'Partner organizations and internship positions.',
    },
    {
      tab: 'documents' as StaffTab,
      title: isThai ? 'เอกสาร' : 'Documents',
      detail: isThai
        ? 'เปิด Resume ของนักศึกษาจากรหัสนักศึกษา'
        : 'Open student resumes by student code.',
    },
    {
      tab: 'user-management' as StaffTab,
      title: isThai ? 'จัดการคำขอ' : 'Request Management',
      detail: isThai
        ? 'ใบสมัคร การสัมภาษณ์ และคำขอสมัครใช้งาน'
        : 'Applications, interviews, and registration requests.',
    },
  ]

  return (
    <div id="staff-dashboard-overview" className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="relative flex flex-col gap-7 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <DashboardBadge tone="primary" label={isThai ? 'พื้นที่เจ้าหน้าที่' : 'Staff workspace'} />
            <h2 className="mt-5 max-w-3xl font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl">
              {displayName || (isThai ? 'สวัสดีเจ้าหน้าที่' : 'Welcome, staff')}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">
              {isThai
                ? 'ภาพรวมบริษัท นักศึกษา ตำแหน่งฝึกงาน และงานที่ต้องดำเนินการ'
                : 'An overview of companies, students, positions, and actionable work.'}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <span className="rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">{data.authEmail}</span>
              <span className="rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary">staff</span>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon
          return (
            <div key={metric.label} className="rounded-2xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-semibold text-muted-foreground">{metric.label}</p>
                <Icon className="size-4 shrink-0 text-primary" />
              </div>
              <p className="mt-3 font-display text-3xl font-bold text-foreground">{metric.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{metric.detail}</p>
            </div>
          )
        })}
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {moduleCards.map((item) => (
          <DashboardButton
            key={item.tab}
            type="button"
            variant="ghost"
            size="lg"
            onClick={() => onNavigate(item.tab)}
            className="h-auto justify-start rounded-2xl border border-border bg-card p-5 text-left shadow-sm hover:border-primary/25 hover:bg-card"
          >
            <p className="text-sm font-bold text-foreground">{item.title}</p>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">{item.detail}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-primary">
              {isThai ? 'เปิดโมดูล' : 'Open module'}
              <ArrowRight className="size-3.5" />
            </span>
          </DashboardButton>
        ))}
      </section>

    </div>
  )
}
