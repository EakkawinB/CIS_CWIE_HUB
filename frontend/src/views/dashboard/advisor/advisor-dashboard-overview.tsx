'use client'

import {
  ArrowRight,
  BriefcaseBusiness,
  CheckCircle2,
  GraduationCap,
  Sparkles,
  UserRoundCheck,
  Users,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import type {
  AdvisorProfileResponseDto,
  AdvisorStudentDto,
} from '@/src/services/api'

import { AdvisorPanel, AdvisorPanelTitle } from './advisor-module-primitives'
import type { AdvisorTab } from './advisor-types'

export function AdvisorDashboardOverview({
  profile,
  students,
  onNavigate,
}: {
  profile: AdvisorProfileResponseDto
  students: AdvisorStudentDto[]
  onNavigate: (tab: AdvisorTab) => void
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const displayName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim()
  const placed = students.filter(
    (student) => student.internship_status === 'placed'
  ).length
  const closed = students.filter(
    (student) => student.internship_status === 'closed'
  ).length
  const companies = new Set(
    students.map((student) => student.company_name).filter(Boolean)
  ).size

  const metrics = [
    {
      icon: Users,
      label: isThai ? 'นักศึกษาในความดูแล' : 'Assigned students',
      value: students.length,
      detail: isThai ? 'จาก /advisors/me/students' : 'From /advisors/me/students',
    },
    {
      icon: UserRoundCheck,
      label: isThai ? 'สถานะ placed' : 'Placed status',
      value: placed,
      detail: isThai ? 'จากรายการที่ดูแลจริง' : 'From live supervised records',
    },
    {
      icon: CheckCircle2,
      label: isThai ? 'สถานะ closed' : 'Closed status',
      value: closed,
      detail: isThai ? 'จากรายการที่ดูแลจริง' : 'From live supervised records',
    },
    {
      icon: BriefcaseBusiness,
      label: isThai ? 'บริษัทในความดูแล' : 'Partner companies',
      value: companies,
      detail: isThai ? 'นับจากข้อมูลการฝึกงาน' : 'Counted from placement records',
    },
  ]

  return (
    <div id="advisor-dashboard-overview" className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-[0_28px_70px_-45px_rgba(59,35,48,0.85)] sm:p-8">
        <div
          className="absolute inset-0 bg-[radial-gradient(circle_at_88%_8%,color-mix(in_oklab,var(--primary)_18%,transparent),transparent_38%),radial-gradient(circle_at_0%_100%,color-mix(in_oklab,var(--secondary)_8%,transparent),transparent_32%)]"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/8 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-primary">
              <Sparkles className="size-3.5" />
              {isThai ? 'พื้นที่อาจารย์ที่ปรึกษา • ข้อมูลสด' : 'Advisor workspace • Live data'}
            </div>
            <h2 className="mt-5 max-w-3xl font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl">
              {displayName || (isThai ? 'สวัสดีอาจารย์' : 'Welcome, advisor')}
              <span className="text-primary">.</span>
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">
              {isThai
                ? 'ติดตามนักศึกษาในความดูแล บริษัท ตำแหน่ง และช่วงการฝึกงานจากข้อมูลจริง'
                : 'Track supervised students, partner companies, positions, and internship periods from live records.'}
            </p>
            {profile.department ? (
              <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                <GraduationCap className="size-3.5" />
                {profile.department}
              </span>
            ) : null}
          </div>

          <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:w-[28rem]">
            {metrics.slice(0, 2).map((metric) => {
              const Icon = metric.icon
              return (
                <div
                  key={metric.label}
                  className="rounded-2xl border border-border bg-background/70 p-4 backdrop-blur"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground">
                        {metric.label}
                      </p>
                      <p className="mt-2 font-display text-3xl font-bold text-foreground">
                        {metric.value}
                      </p>
                    </div>
                    <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                      <Icon className="size-4" />
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] text-muted-foreground">{metric.detail}</p>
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

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(20rem,0.75fr)]">
        <AdvisorPanel>
          <AdvisorPanelTitle
            title={isThai ? 'นักศึกษาในความดูแล' : 'Supervised student snapshot'}
            description={
              isThai
                ? 'รายชื่อและสถานะจากความสัมพันธ์ที่ปรึกษาจริง'
                : 'Names and placement status from the live advisor assignment.'
            }
            action={
              <button
                type="button"
                onClick={() => onNavigate('students')}
                className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
              >
                {isThai ? 'ดูทั้งหมด' : 'View all'}
                <ArrowRight className="size-3.5" />
              </button>
            }
          />
          {students.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {isThai ? 'ยังไม่มีนักศึกษาในความดูแล' : 'No students in the current advisor assignment.'}
            </p>
          ) : (
            <div className="space-y-3">
              {students.slice(0, 5).map((student) => (
                <div
                  key={student.student_id}
                  className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {student.student_name}
                    </p>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {student.company_name} · {student.position_name}
                    </p>
                  </div>
                  <span className="w-fit rounded-full bg-card px-2.5 py-1 text-[10px] font-bold text-muted-foreground ring-1 ring-border">
                    {student.internship_status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </AdvisorPanel>

        <AdvisorPanel>
          <AdvisorPanelTitle
            title={isThai ? 'คิวงานที่ต้องดำเนินการ' : 'Actionable queues'}
            description={
              isThai
                ? 'เฉพาะคิวที่มี endpoint และข้อมูลจริงเท่านั้น'
                : 'Only queues backed by a live endpoint and records are shown.'
            }
          />
          <div className="rounded-2xl border border-dashed border-border bg-muted/25 p-5 text-center">
            <p className="text-sm font-semibold text-foreground">
              {isThai ? 'ยังไม่มีคิวตรวจบันทึก นิเทศ หรือการสอบ' : 'No diary, visit, or examination queues'}
            </p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {isThai
                ? 'โมดูลเหล่านี้อยู่ใน Phase 2 และไม่มีข้อมูลจำลอง'
                : 'These modules are Phase 2 and contain no simulated records.'}
            </p>
          </div>
        </AdvisorPanel>
      </div>
    </div>
  )
}
