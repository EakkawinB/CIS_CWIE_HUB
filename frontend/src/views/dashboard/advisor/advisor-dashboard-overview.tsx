'use client'

import {
  ArrowRight,
  BriefcaseBusiness,
  CheckCircle2,
  GraduationCap,
  UserRoundCheck,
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
import type { AdvisorStudentDto } from '@/src/services/api'

import type { AdvisorTab } from './advisor-types'

const formatInternshipStatus = createEnumFormatter('internshipStatus')

export function AdvisorDashboardOverview({
  profile,
  students,
  onNavigate,
}: {
  profile: { first_name?: string | null; last_name?: string | null; department?: string | null }
  students: AdvisorStudentDto[]
  onNavigate: (tab: AdvisorTab) => void
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const displayName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim()
  const placed = students.filter((student) => student.internship_status === 'placed').length
  const closed = students.filter((student) => student.internship_status === 'closed').length
  const companies = new Set(students.map((student) => student.company_name).filter(Boolean)).size

  const metrics = [
    { icon: Users, label: isThai ? 'นักศึกษาในความดูแล' : 'Assigned students', value: students.length, detail: isThai ? 'จาก /advisors/me/students' : 'From /advisors/me/students' },
    { icon: UserRoundCheck, label: isThai ? 'สถานะ placed' : 'Placed status', value: placed, detail: isThai ? 'จากรายการที่ดูแลจริง' : 'From live supervised records' },
    { icon: CheckCircle2, label: isThai ? 'สถานะ closed' : 'Closed status', value: closed, detail: isThai ? 'จากรายการที่ดูแลจริง' : 'From live supervised records' },
    { icon: BriefcaseBusiness, label: isThai ? 'บริษัทในความดูแล' : 'Partner companies', value: companies, detail: isThai ? 'นับจากข้อมูลการฝึกงาน' : 'Counted from placement records' },
  ]

  return (
    <div id="advisor-dashboard-overview" className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <DashboardBadge tone="primary" label={isThai ? 'พื้นที่อาจารย์ที่ปรึกษา • ข้อมูลสด' : 'Advisor workspace • Live data'} />
            <h2 className="mt-5 max-w-3xl font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl">{displayName || (isThai ? 'สวัสดีอาจารย์' : 'Welcome, advisor')}</h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">{isThai ? 'ติดตามนักศึกษาในความดูแล บริษัท ตำแหน่ง และช่วงการฝึกงานจากข้อมูลจริง' : 'Track supervised students, partner companies, positions, and internship periods from live records.'}</p>
            {profile.department ? <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground"><GraduationCap className="size-3.5" />{profile.department}</span> : null}
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon
          return <div key={metric.label} className="rounded-2xl border border-border bg-card p-5 shadow-sm"><div className="flex items-start justify-between gap-3"><p className="text-xs font-semibold text-muted-foreground">{metric.label}</p><Icon className="size-4 shrink-0 text-primary" /></div><p className="mt-3 font-display text-3xl font-bold text-foreground">{metric.value}</p><p className="mt-1 text-xs text-muted-foreground">{metric.detail}</p></div>
        })}
      </section>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(20rem,0.75fr)]">
        <DashboardPanel>
          <DashboardPanelTitle title={isThai ? 'นักศึกษาในความดูแล' : 'Supervised student snapshot'} description={isThai ? 'รายชื่อและสถานะจากความสัมพันธ์ที่ปรึกษาจริง' : 'Names and placement status from the live advisor assignment.'} action={<DashboardButton type="button" variant="ghost" size="md" onClick={() => onNavigate('students')}>{isThai ? 'ดูทั้งหมด' : 'View all'}<ArrowRight className="size-4" /></DashboardButton>} />
          <div className="space-y-3">
            {students.slice(0, 5).map((student) => <div key={student.student_id} className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="truncate text-sm font-semibold text-foreground">{student.student_name}</p><p className="mt-1 truncate text-xs text-muted-foreground">{student.company_name} · {student.position_name}</p></div><DashboardBadge tone="neutral" label={formatInternshipStatus(student.internship_status, language)} /></div>)}
          </div>
        </DashboardPanel>
        <DashboardPanel className="min-w-0">
          <DashboardPanelTitle title={isThai ? 'คิวงานที่ต้องดำเนินการ' : 'Actionable queues'} description={isThai ? 'เฉพาะคิวที่มี endpoint และข้อมูลจริงเท่านั้น' : 'Only queues backed by a live endpoint and records are shown.'} />
          <div className="rounded-2xl border border-dashed border-border bg-muted/25 p-5 text-center"><p className="text-sm font-semibold text-foreground">{isThai ? 'ยังไม่มีคิวตรวจบันทึก นิเทศ หรือการสอบ' : 'No diary, visit, or examination queues'}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{isThai ? 'โมดูลเหล่านี้ยังไม่มี endpoint ที่ใช้งานได้' : 'These modules do not yet have a usable endpoint.'}</p></div>
        </DashboardPanel>
      </div>
    </div>
  )
}
