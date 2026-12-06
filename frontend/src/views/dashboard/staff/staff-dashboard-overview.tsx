'use client'

import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'

import { StaffPanel, StaffPanelTitle } from './staff-module-primitives'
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

  return (
    <div id="staff-dashboard-overview" className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-[0_28px_70px_-45px_rgba(59,35,48,0.85)] sm:p-8">
        <div
          className="absolute inset-0 bg-[radial-gradient(circle_at_88%_8%,color-mix(in_oklab,var(--primary)_18%,transparent),transparent_38%),radial-gradient(circle_at_0%_100%,color-mix(in_oklab,var(--secondary)_8%,transparent),transparent_32%)]"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-7 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/8 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-primary">
              <Sparkles className="size-3.5" />
              {isThai ? 'ศูนย์ควบคุมเจ้าหน้าที่ • ข้อมูลสด' : 'Staff control center • Live data'}
            </div>
            <h2 className="mt-5 max-w-3xl font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl">
              {displayName || (isThai ? 'สวัสดีเจ้าหน้าที่' : 'Welcome, staff')}
              <span className="text-primary">.</span>
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">
              {isThai
                ? 'ภาพรวมบริษัท นักศึกษา ตำแหน่งฝึกงาน และคิวงานที่ตรวจสอบได้จากระบบจริง'
                : 'A verified overview of companies, students, positions, and actionable workflows from live systems.'}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <span className="rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                {data.authEmail}
              </span>
              <span className="rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary">
                staff
              </span>
            </div>
          </div>

          <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:w-[30rem]">
            {metrics.slice(0, 2).map((metric) => {
              const Icon = metric.icon
              return (
                <div
                  key={metric.label}
                  className="rounded-2xl border border-border bg-background/70 p-4 backdrop-blur"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs font-semibold text-muted-foreground">
                      {metric.label}
                    </p>
                    <Icon className="size-4 shrink-0 text-primary" />
                  </div>
                  <p className="mt-2 font-display text-2xl font-bold text-foreground">
                    {metric.value}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">{metric.detail}</p>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon
          return (
            <div
              key={`card-${metric.label}`}
              className="rounded-2xl border border-border bg-card p-5 shadow-[0_12px_30px_-26px_rgba(59,35,48,0.7)]"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                  {metric.label}
                </p>
                <Icon className="size-4 text-primary" />
              </div>
              <p className="mt-3 font-display text-3xl font-bold text-foreground">
                {metric.value}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{metric.detail}</p>
            </div>
          )
        })}
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {moduleCards.map((item) => (
          <button
            key={item.tab}
            type="button"
            onClick={() => onNavigate(item.tab)}
            className="group rounded-2xl border border-border bg-card p-5 text-left shadow-[0_12px_30px_-26px_rgba(59,35,48,0.7)] transition hover:-translate-y-0.5 hover:border-primary/25"
          >
            <p className="text-sm font-bold text-foreground">{item.title}</p>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">{item.detail}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-primary">
              {isThai ? 'เปิดโมดูล' : 'Open module'}
              <ArrowRight className="size-3.5" />
            </span>
          </button>
        ))}
      </section>

      <StaffPanel>
        <StaffPanelTitle
          title={isThai ? 'สถานะแหล่งข้อมูล' : 'Data source health'}
          description={
            isThai
              ? 'แสดงเฉพาะ endpoint ที่พยายามอ่านในหน้านี้'
              : 'Only the endpoints attempted by this workspace are shown.'
          }
          action={<ShieldCheck className="size-5 text-primary" />}
        />
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[
            ['/staffs/me', Boolean(data.profile)],
            ['/companies', Boolean(data.companies)],
            ['/positions', Boolean(data.positions)],
            ['/staffs/advisor-assignments', Boolean(data.assignments)],
            ['/staffs/advisor-assignments/active-advisors', Boolean(data.activeAdvisors)],
            ['/staffs/advisor-assignments/eligible-students', Boolean(data.eligibleStudents)],
            ['/staffs/applications', Boolean(data.applications)],
            ['/staffs/registrations', Boolean(data.registrations)],
            ['/auth/me', Boolean(data.authEmail)],
          ].map(([endpoint, ok]) => (
            <div
              key={String(endpoint)}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 px-3 py-2.5"
            >
              <span className="min-w-0 truncate font-mono text-[11px] text-foreground">
                {String(endpoint)}
              </span>
              <span
                className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${
                  ok
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'bg-destructive/10 text-destructive'
                }`}
              >
                {ok ? '200' : 'Error'}
              </span>
            </div>
          ))}
        </div>
      </StaffPanel>
    </div>
  )
}
