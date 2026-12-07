'use client'

import { useState } from 'react'
import { Building2, CalendarDays, GraduationCap, Mail, UserRound } from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DataTable,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
import type { AdvisorStudentDto } from '@/src/services/api'

import {
  AdvisorEmptyModule,
  AdvisorModuleHeader,
  AdvisorPanel,
  AdvisorPanelTitle,
} from './advisor-module-primitives'

const formatInternshipStatus = createEnumFormatter('internshipStatus')

function formatDate(value: string | null | undefined, language: 'en' | 'th') {
  if (!value) return '—'
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

export function AdvisorStudentsModule({ students }: { students: AdvisorStudentDto[] }) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [selectedId, setSelectedId] = useState<number | null>(students[0]?.student_id ?? null)
  const selected = students.find((student) => student.student_id === selectedId) ?? students[0]

  return (
    <div id="advisor-students-module" className="space-y-6">
      <AdvisorModuleHeader title={isThai ? 'นักศึกษาในความดูแล' : 'Assigned Students Roster'} description={isThai ? 'รายชื่อ บริษัท ตำแหน่ง และช่วงฝึกงานจาก /advisors/me/students' : 'Names, companies, positions, and internship periods from /advisors/me/students.'} />
      {students.length === 0 ? (
        <AdvisorEmptyModule title={isThai ? 'ยังไม่มีนักศึกษาในความดูแล' : 'No students in the current assignment'} description={isThai ? 'รายการจะปรากฏเมื่อมีการมอบหมายนักศึกษาให้อาจารย์ที่ปรึกษาคนนี้ในฐานข้อมูล' : 'Students will appear when they are assigned to this advisor in the database.'} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(20rem,0.65fr)]">
          <AdvisorPanel>
            <AdvisorPanelTitle title={isThai ? 'รายชื่อนักศึกษา' : 'Student directory'} description={isThai ? 'เลือกนักศึกษาเพื่อดูรายละเอียดจากข้อมูลจริง' : 'Select a student to inspect the live placement details.'} action={<DashboardBadge tone="neutral" label={`${students.length} ${isThai ? 'คน' : 'students'}`} />} />
            <div className="hidden md:block">
              <DataTable caption={isThai ? 'รายชื่อนักศึกษาในความดูแล' : 'Supervised student roster'}>
                <thead className="bg-muted/40 text-xs font-bold text-muted-foreground"><tr><th className="px-4 py-3">{isThai ? 'นักศึกษา' : 'Student'}</th><th className="px-4 py-3">{isThai ? 'บริษัท / ตำแหน่ง' : 'Company / position'}</th><th className="px-4 py-3">{isThai ? 'ช่วงฝึกงาน' : 'Internship period'}</th><th className="px-4 py-3 text-right">{isThai ? 'สถานะ' : 'Status'}</th></tr></thead>
                <tbody className="divide-y divide-border">{students.map((student) => { const active = selected?.student_id === student.student_id; return <tr key={student.student_id} className={active ? 'bg-primary/5' : 'hover:bg-muted/25'}><td className="px-4 py-3"><DashboardButton type="button" variant="ghost" size="sm" onClick={() => setSelectedId(student.student_id)} className="h-auto justify-start px-0 py-0 text-left" aria-pressed={active}><span><span className="block font-semibold text-foreground">{student.student_name}</span><span className="mt-1 block font-mono text-xs text-muted-foreground">{student.student_code || student.student_id}</span></span></DashboardButton></td><td className="px-4 py-3"><p className="font-medium text-foreground">{student.company_name}</p><p className="mt-1 text-xs text-muted-foreground">{student.position_name}</p></td><td className="px-4 py-3 text-muted-foreground">{formatDate(student.start_date, language)} — {formatDate(student.end_date, language)}</td><td className="px-4 py-3 text-right"><DashboardBadge tone="neutral" label={formatInternshipStatus(student.internship_status, language)} /></td></tr> })}</tbody>
              </DataTable>
            </div>
            <div className="grid gap-3 md:hidden">{students.map((student) => <article key={student.student_id} className={`rounded-xl border p-4 ${selected?.student_id === student.student_id ? 'border-primary/30 bg-primary/5' : 'border-border bg-card'}`}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-semibold text-foreground">{student.student_name}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{student.student_code || student.student_id}</p></div><DashboardBadge tone="neutral" label={formatInternshipStatus(student.internship_status, language)} /></div><p className="mt-3 text-sm text-foreground">{student.company_name} · {student.position_name}</p><p className="mt-1 text-xs text-muted-foreground">{formatDate(student.start_date, language)} — {formatDate(student.end_date, language)}</p><DashboardButton type="button" variant="outline" size="md" className="mt-4 w-full" onClick={() => setSelectedId(student.student_id)}>{isThai ? 'ดูรายละเอียด' : 'View details'}</DashboardButton></article>)}</div>
          </AdvisorPanel>
          <AdvisorPanel>
            {selected ? <div><div className="border-b border-border pb-4"><span className="text-xs font-bold text-muted-foreground">{isThai ? 'ข้อมูลนักศึกษาที่ดูแล' : 'Supervised student metadata'}</span><h3 className="mt-2 font-display text-xl font-bold text-foreground">{selected.student_name}</h3><p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground"><Mail className="size-3.5" />{selected.email}</p></div><dl className="mt-5 space-y-4">{[{ icon: Building2, label: isThai ? 'บริษัท' : 'Company', value: selected.company_name }, { icon: GraduationCap, label: isThai ? 'ตำแหน่ง' : 'Position', value: selected.position_name }, { icon: CalendarDays, label: isThai ? 'ช่วงฝึกงาน' : 'Internship period', value: `${formatDate(selected.start_date, language)} — ${formatDate(selected.end_date, language)}` }, { icon: UserRound, label: isThai ? 'สถานะการฝึกงาน' : 'Placement status', value: formatInternshipStatus(selected.internship_status, language) }].map((field) => { const Icon = field.icon; return <div key={field.label} className="flex items-start gap-3"><Icon className="mt-0.5 size-4 shrink-0 text-primary" /><div><dt className="text-xs font-bold text-muted-foreground">{field.label}</dt><dd className="mt-1 text-sm font-semibold text-foreground">{field.value}</dd></div></div> })}</dl></div> : <div className="flex min-h-64 flex-col items-center justify-center text-center"><UserRound className="size-8 text-muted-foreground" /><p className="mt-3 text-sm text-muted-foreground">{isThai ? 'เลือกนักศึกษาเพื่อดูรายละเอียด' : 'Select a student to view details.'}</p></div>}
          </AdvisorPanel>
        </div>
      )}
    </div>
  )
}
