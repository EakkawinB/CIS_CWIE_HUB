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
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'

import type { StaffTab, StaffWorkspaceData } from './staff-types'

const formatConnection = createEnumFormatter('apiConnection')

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
      detail: isThai ? 'จาก /companies' : 'From /companies',
    },
    {
      icon: Users,
      label: isThai ? 'นักศึกษาที่มีที่ปรึกษา' : 'Students with advisors',
      value: data.assignments?.length ?? '—',
      detail: isThai ? 'จาก /staffs/advisor-assignments' : 'From advisor assignments',
    },
    {
      icon: GraduationCap,
      label: isThai ? 'อาจารย์ที่ปรึกษาที่ใช้งาน' : 'Active advisors',
      value: data.activeAdvisors?.length ?? '—',
      detail: isThai ? 'จาก active-advisors' : 'From active-advisors',
    },
    {
      icon: ClipboardCheck,
      label: isThai ? 'ตำแหน่งที่เปิด' : 'Open positions',
      value: data.positions ? openPositions : '—',
      detail: isThai ? 'จาก /positions' : 'From /positions',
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

  const endpointRows: Array<[string, boolean]> = [
    ['/staffs/me', Boolean(data.profile)],
    ['/companies', Boolean(data.companies)],
    ['/positions', Boolean(data.positions)],
    ['/staffs/advisor-assignments', Boolean(data.assignments)],
    ['/staffs/advisor-assignments/active-advisors', Boolean(data.activeAdvisors)],
    ['/staffs/advisor-assignments/eligible-students', Boolean(data.eligibleStudents)],
    ['/staffs/applications', Boolean(data.applications)],
    ['/staffs/registrations', Boolean(data.registrations)],
    ['/auth/me', Boolean(data.authEmail)],
  ]

  return (
    <div id="staff-dashboard-overview" className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="relative flex flex-col gap-7 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <DashboardBadge tone="primary" label={isThai ? 'ศูนย์ควบคุมเจ้าหน้าที่ • ข้อมูลสด' : 'Staff control center • Live data'} />
            <h2 className="mt-5 max-w-3xl font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl">
              {displayName || (isThai ? 'สวัสดีเจ้าหน้าที่' : 'Welcome, staff')}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">
              {isThai
                ? 'ภาพรวมบริษัท นักศึกษา ตำแหน่งฝึกงาน และคิวงานที่ตรวจสอบได้จากระบบจริง'
                : 'A verified overview of companies, students, positions, and actionable workflows from live systems.'}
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

      <details className="group rounded-2xl border border-border bg-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 text-sm font-semibold text-foreground">
          <span className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-primary" />
            {isThai ? 'รายละเอียดแหล่งข้อมูล' : 'Data-source details'}
          </span>
          <span className="text-xs text-muted-foreground group-open:hidden">{isThai ? 'แสดง' : 'Show'}</span>
          <span className="hidden text-xs text-muted-foreground group-open:inline">{isThai ? 'ซ่อน' : 'Hide'}</span>
        </summary>
        <div className="border-t border-border p-5">
          <DashboardPanelTitle
            title={isThai ? 'สถานะแหล่งข้อมูล' : 'Data source health'}
            description={isThai ? 'แสดงเฉพาะ endpoint ที่พยายามอ่านในหน้านี้' : 'Only the endpoints attempted by this workspace are shown.'}
          />
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {endpointRows.map(([endpoint, ok]) => (
              <div key={endpoint} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 px-3 py-2.5">
                <span className="min-w-0 truncate font-mono text-xs text-foreground">{endpoint}</span>
                <DashboardBadge tone={ok ? 'success' : 'destructive'} label={formatConnection(ok ? 'connected' : 'unavailable', language)} />
              </div>
            ))}
          </div>
        </div>
      </details>
    </div>
  )
}
