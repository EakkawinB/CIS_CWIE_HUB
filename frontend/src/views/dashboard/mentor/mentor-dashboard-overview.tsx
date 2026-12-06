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
  onNavigate,
}: {
  profile: MentorProfileResponseDto
  authEmail: string
  permissions: string[]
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
            detail: isThai ? 'ยังไม่มี endpoint สำหรับพี่เลี้ยง' : 'No mentor-scoped endpoint',
            tab: 'students' as MentorTab,
          },
          {
            icon: Clock,
            title: isThai ? 'ใบลงเวลารอลงนาม' : 'Timesheets awaiting signature',
            detail: isThai ? 'ยังไม่มีคิวใบลงเวลา' : 'No timesheet queue',
            tab: 'timesheets-review' as MentorTab,
          },
          {
            icon: BriefcaseBusiness,
            title: isThai ? 'การประเมินผลการปฏิบัติงาน' : 'Workplace evaluations',
            detail: isThai ? 'ยังไม่มี endpoint การประเมิน' : 'No evaluation endpoint',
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
            ].map(([endpoint, label]) => (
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
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-600/15 dark:text-emerald-300">
                  Connected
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
                ? 'ไม่มีข้อมูลจำลองสำหรับโมดูลที่ยังไม่มี endpoint'
                : 'No simulated records are used for modules without endpoints.'
            }
            action={<Database className="size-5 text-primary" />}
          />
          <div className="rounded-2xl border border-dashed border-border bg-muted/25 p-5 text-center">
            <p className="text-sm font-semibold text-foreground">
              {isThai ? 'ยังไม่มีคิวงานให้ดำเนินการ' : 'No actionable queues'}
            </p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {isThai
                ? 'นักศึกษา ใบลงเวลา และการประเมินจะแสดงเมื่อมีข้อมูลจริง'
                : 'Students, timesheets, and evaluations will appear when live data is available.'}
            </p>
          </div>
        </MentorPanel>
      </div>
    </div>
  )
}
