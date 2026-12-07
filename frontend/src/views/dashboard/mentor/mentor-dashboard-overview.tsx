'use client'

import { ArrowRight, BadgeCheck, BriefcaseBusiness, Clock, Users } from 'lucide-react'

import { DashboardBadge, DashboardButton, DashboardPanel, DashboardPanelTitle } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import type { MentorProfileResponseDto } from '@/src/services/api'

import type { MentorTab } from './mentor-types'


export function MentorDashboardOverview({ profile, authEmail, permissions, studentsCount, pendingTimesheetsCount, evaluationsCount, moduleErrors, onNavigate }: { profile: MentorProfileResponseDto; authEmail: string; permissions: string[]; studentsCount: number; pendingTimesheetsCount: number; evaluationsCount: number; moduleErrors: { students: string | null; timesheets: string | null; evaluations: string | null }; onNavigate: (tab: MentorTab) => void }) {
  const { language } = useLanguage(); const isThai = language === 'th'
  const displayName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim()
  const metrics = [
    { icon: BadgeCheck, label: isThai ? 'สถานะโปรไฟล์' : 'Profile status', value: isThai ? 'พร้อมใช้งาน' : 'Live', detail: isThai ? 'ข้อมูลโปรไฟล์ที่บันทึกไว้' : 'Saved profile details' },
    { icon: Clock, label: isThai ? 'ขอบเขตปีการศึกษา' : 'Academic-year scope', value: profile.academic_year_id ? (isThai ? 'กำหนดแล้ว' : 'Linked') : (isThai ? 'ไม่ระบุ' : 'Not specified'), detail: isThai ? 'จากโปรไฟล์พี่เลี้ยง' : 'From mentor profile' },
  ]
  return <div id="mentor-dashboard-overview" className="space-y-6">
    <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8"><div className="relative flex flex-col gap-7 xl:flex-row xl:items-center xl:justify-between"><div><DashboardBadge tone="primary" label={isThai ? 'พื้นที่พี่เลี้ยง' : 'Mentor workspace'} /><h2 className="mt-5 max-w-3xl font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl">{displayName || (isThai ? 'สวัสดีพี่เลี้ยง' : 'Welcome, mentor')}</h2><p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">{isThai ? 'พื้นที่สำหรับตรวจนักศึกษา ใบลงเวลา และการประเมินจากสถานประกอบการ โดยใช้เฉพาะข้อมูลที่ตรวจสอบได้' : 'The workplace workspace for students, timesheets, and performance evaluation, limited to verifiable data.'}</p><div className="mt-6 flex flex-wrap gap-2"><span className="rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">{authEmail}</span><span className="rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary">mentor</span></div></div><div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:w-[30rem]">{metrics.map((metric) => { const Icon = metric.icon; return <div key={metric.label} className="rounded-2xl border border-border bg-background/70 p-4"><div className="flex items-start justify-between gap-3"><p className="text-xs font-semibold text-muted-foreground">{metric.label}</p><Icon className="size-4 shrink-0 text-primary" /></div><p className="mt-2 font-display text-xl font-bold text-foreground">{metric.value}</p><p className="mt-1 text-xs text-muted-foreground">{metric.detail}</p></div> })}</div></div></section>
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[
      { icon: Users, title: isThai ? 'นักศึกษาในความดูแล' : 'Supervised students', detail: moduleErrors.students ? (isThai ? 'โหลดข้อมูลไม่สำเร็จ' : 'Data unavailable') : `${studentsCount} ${isThai ? 'รายการ' : 'records'}`, tab: 'students' as MentorTab },
      { icon: Clock, title: isThai ? 'ใบลงเวลารอตรวจ' : 'Timesheets awaiting review', detail: moduleErrors.timesheets ? (isThai ? 'โหลดข้อมูลไม่สำเร็จ' : 'Data unavailable') : `${pendingTimesheetsCount} ${isThai ? 'ฉบับ' : 'pending'}`, tab: 'timesheets-review' as MentorTab },
      { icon: BriefcaseBusiness, title: isThai ? 'การประเมินผลการปฏิบัติงาน' : 'Workplace evaluations', detail: moduleErrors.evaluations ? (isThai ? 'โหลดข้อมูลไม่สำเร็จ' : 'Data unavailable') : `${evaluationsCount} ${isThai ? 'รายการ' : 'records'}`, tab: 'evaluation' as MentorTab },
    ].map((item) => { const Icon = item.icon; return <DashboardButton key={item.title} type="button" variant="ghost" size="lg" onClick={() => onNavigate(item.tab)} className="h-auto justify-start rounded-2xl border border-border bg-card p-5 text-left shadow-sm hover:border-primary/25 hover:bg-card"><div className="flex items-start justify-between gap-3"><p className="text-sm font-bold text-foreground">{item.title}</p><Icon className="size-4 text-primary" /></div><p className="mt-3 text-xs leading-5 text-muted-foreground">{item.detail}</p><span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-primary">{isThai ? 'เปิดโมดูล' : 'Open module'}<ArrowRight className="size-3.5" /></span></DashboardButton> })}</section>
  </div>
}
