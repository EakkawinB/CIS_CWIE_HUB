'use client'

import {
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  Clock,
  Database,
  KeyRound,
  Sparkles,
  Users,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import type { MentorProfileResponseDto } from '@/src/services/api'

import { MentorPanel, MentorPanelTitle } from './mentor-module-primitives'
import type { MentorTab } from './mentor-types'

export function MentorDashboardOverview({
  profile,
  authEmail,
  permissions,
  studentsCount,
  pendingTimesheetsCount,
  evaluationsCount,
  moduleErrors,
  onNavigate,
}: {
  profile: MentorProfileResponseDto
  authEmail: string
  permissions: string[]
  studentsCount: number
  pendingTimesheetsCount: number
  evaluationsCount: number
  moduleErrors: {
    students: string | null
    timesheets: string | null
    evaluations: string | null
  }
  onNavigate: (tab: MentorTab) => void
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const displayName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim()

  const metrics = [
    {
      icon: BadgeCheck,
      label: isThai ? 'สถานะโปรไฟล์' : 'Profile status',
      value: isThai ? 'พร้อมใช้งาน' : 'Live',
      detail: isThai ? 'จาก /mentors/me' : 'From /mentors/me',
    },
    {
      icon: KeyRound,
      label: isThai ? 'สิทธิ์ที่ยืนยันแล้ว' : 'Verified permissions',
      value: permissions.length,
      detail: isThai ? 'จาก /auth/me' : 'From /auth/me',
    },
    {
      icon: Clock,
      label: isThai ? 'ขอบเขตปีการศึกษา' : 'Academic-year scope',
      value: profile.academic_year_id
        ? isThai
          ? 'กำหนดแล้ว'
          : 'Linked'
        : isThai
          ? 'ไม่ระบุ'
          : 'Not specified',
      detail: isThai ? 'จากโปรไฟล์พี่เลี้ยง' : 'From mentor profile',
    },
  ]

  return (
    <div id="mentor-dashboard-overview" className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-[0_28px_70px_-45px_rgba(59,35,48,0.85)] sm:p-8">
        <div
          className="absolute inset-0 bg-[radial-gradient(circle_at_88%_8%,color-mix(in_oklab,var(--primary)_18%,transparent),transparent_38%),radial-gradient(circle_at_0%_100%,color-mix(in_oklab,var(--secondary)_8%,transparent),transparent_32%)]"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-7 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/8 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-primary">
              <Sparkles className="size-3.5" />
              {isThai ? 'พื้นที่พี่เลี้ยง • ข้อมูลสด' : 'Mentor workspace • Live data'}
            </div>
            <h2 className="mt-5 max-w-3xl font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl">
              {displayName || (isThai ? 'สวัสดีพี่เลี้ยง' : 'Welcome, mentor')}
              <span className="text-primary">.</span>
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">
              {isThai
                ? 'พื้นที่สำหรับตรวจนักศึกษา ใบลงเวลา และการประเมินจากสถานประกอบการ โดยใช้เฉพาะข้อมูลที่ตรวจสอบได้'
                : 'The workplace workspace for students, timesheets, and performance evaluation, limited to verifiable data.'}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <span className="rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                {authEmail}
              </span>
              <span className="rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary">
                mentor
              </span>
            </div>
          </div>

          <div className="grid min-w-0 gap-3 sm:grid-cols-3 xl:w-[30rem]">
            {metrics.map((metric) => {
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
                  <p className="mt-2 break-words font-display text-xl font-bold leading-tight text-foreground">
                    {metric.value}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">{metric.detail}</p>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[
          {
            icon: Users,
            title: isThai ? 'นักศึกษาในความดูแล' : 'Supervised students',
            detail: moduleErrors.students
              ? isThai
                ? 'โหลดข้อมูลไม่สำเร็จ'
                : 'Data unavailable'
              : isThai
                ? `${studentsCount} รายการจาก /mentors/me/students`
                : `${studentsCount} records from /mentors/me/students`,
            tab: 'students' as MentorTab,
          },
          {
            icon: Clock,
            title: isThai ? 'ใบลงเวลารอตรวจ' : 'Timesheets awaiting review',
            detail: moduleErrors.timesheets
              ? isThai
                ? 'โหลดข้อมูลไม่สำเร็จ'
                : 'Data unavailable'
              : isThai
                ? `${pendingTimesheetsCount} ฉบับรอตรวจจาก /mentors/me/timesheets`
                : `${pendingTimesheetsCount} pending from /mentors/me/timesheets`,
            tab: 'timesheets-review' as MentorTab,
          },
          {
            icon: BriefcaseBusiness,
            title: isThai ? 'การประเมินผลการปฏิบัติงาน' : 'Workplace evaluations',
            detail: moduleErrors.evaluations
              ? isThai
                ? 'โหลดข้อมูลไม่สำเร็จ'
                : 'Data unavailable'
              : isThai
                ? `${evaluationsCount} รายการจาก /mentors/me/evaluations`
                : `${evaluationsCount} records from /mentors/me/evaluations`,
            tab: 'evaluation' as MentorTab,
          },
        ].map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.title}
              type="button"
              onClick={() => onNavigate(item.tab)}
              className="group rounded-2xl border border-border bg-card p-5 text-left shadow-[0_12px_30px_-26px_rgba(59,35,48,0.7)] transition hover:-translate-y-0.5 hover:border-primary/25"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-bold text-foreground">{item.title}</p>
                <Icon className="size-4 text-primary" />
              </div>
              <p className="mt-3 text-xs leading-5 text-muted-foreground">
                {item.detail}
              </p>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-primary">
                {isThai ? 'เปิดโมดูล' : 'Open module'}
                <ArrowRight className="size-3.5" />
              </span>
            </button>
          )
        })}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(20rem,0.8fr)]">
        <MentorPanel>
          <MentorPanelTitle
            title={isThai ? 'การเชื่อมต่อข้อมูล' : 'Live data connections'}
            description={
              isThai
                ? 'เฉพาะ endpoint ที่โหลดสำเร็จในหน้านี้'
                : 'Only endpoints successfully loaded for this workspace.'
            }
          />
          <div className="overflow-hidden rounded-xl border border-border">
            {[
              ['GET /mentors/me', isThai ? 'โปรไฟล์พี่เลี้ยง' : 'Mentor profile'],
              ['GET /auth/me', isThai ? 'ตัวตนและสิทธิ์' : 'Identity and permissions'],
              ['GET /mentors/me/students', isThai ? 'รายชื่อนักศึกษาในความดูแล' : 'Supervised student roster', moduleErrors.students],
              ['GET /mentors/me/timesheets', isThai ? 'คิวใบลงเวลา' : 'Timesheet review queue', moduleErrors.timesheets],
              ['GET /mentors/me/evaluations', isThai ? 'ผลการประเมิน' : 'Evaluation history', moduleErrors.evaluations],
            ].map(([endpoint, label, error]) => (
              <div
                key={endpoint}
                className="flex items-center justify-between gap-4 border-b border-border px-4 py-4 last:border-0"
              >
                <div>
                  <p className="font-mono text-xs font-semibold text-foreground">
                    {endpoint}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{label}</p>
                </div>
                <span
                  className={
                    error
                      ? 'rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-bold text-destructive ring-1 ring-destructive/20'
                      : 'rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-600/15 dark:text-emerald-300'
                  }
                >
                  {error
                    ? isThai
                      ? 'ไม่พร้อมใช้งาน'
                      : 'Unavailable'
                    : 'Connected'}
                </span>
              </div>
            ))}
          </div>
        </MentorPanel>

        <MentorPanel>
          <MentorPanelTitle
            title={isThai ? 'คิวงานที่ต้องดำเนินการ' : 'Actionable queues'}
            description={
              isThai
                ? 'คิวนี้มาจากข้อมูลจริงเท่านั้น ไม่มีรายการจำลอง'
                : 'These queues use live records only; no simulated entries are shown.'
            }
            action={<Database className="size-5 text-primary" />}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-primary/15 bg-primary/5 p-5">
              <p className="text-xs font-semibold text-muted-foreground">
                {isThai ? 'ใบลงเวลารอตรวจ' : 'Timesheets pending'}
              </p>
              <p className="mt-2 font-display text-3xl font-bold text-primary">
                {pendingTimesheetsCount}
              </p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {isThai
                  ? 'ใช้ PATCH /mentors/me/timesheets/{id} เพื่ออนุมัติหรือส่งแก้ไข'
                  : 'Use PATCH /mentors/me/timesheets/{id} to approve or return.'}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-muted/25 p-5">
              <p className="text-xs font-semibold text-muted-foreground">
                {isThai ? 'ผลการประเมินที่บันทึกแล้ว' : 'Saved evaluations'}
              </p>
              <p className="mt-2 font-display text-3xl font-bold text-foreground">
                {evaluationsCount}
              </p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {isThai
                  ? 'บันทึกผ่าน POST /mentors/me/evaluations'
                  : 'Persisted through POST /mentors/me/evaluations.'}
              </p>
            </div>
          </div>
        </MentorPanel>
      </div>
    </div>
  )
}
