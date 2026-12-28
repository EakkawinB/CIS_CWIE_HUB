'use client'

import {
  DashboardBadge,
  DataTable,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'

import {
  StaffEndpointError,
  StaffModuleHeader,
  StaffPanel,
  StaffPanelTitle,
} from './staff-module-primitives'
import { StaffRegistrationQueue } from './staff-registration-queue'
import type { StaffWorkspaceData } from './staff-types'

const formatInternshipStatus = createEnumFormatter('internshipStatus')

function statusTone(status: string) {
  if (status === 'placed') return 'success' as const
  if (status === 'closed') return 'destructive' as const
  return 'warning' as const
}

export function StaffStudentsModule({ data }: { data: StaffWorkspaceData }) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const students = data.eligibleStudents ?? []

  return (
    <div id="staff-students-module" className="space-y-6">
      <StaffRegistrationQueue />

      <StaffModuleHeader
        title={isThai ? 'นักศึกษา CWIE' : 'CWIE Students'}
        description={isThai ? 'แสดงนักศึกษาที่มีสถานะฝึกงานและพร้อมรับการมอบหมายที่ปรึกษา' : 'Shows students with placement records who are eligible for advisor assignment.'}
      />

      {data.errors.eligibleStudents ? (
        <StaffEndpointError message={data.errors.eligibleStudents} />
      ) : students.length === 0 ? (
        <div className="rounded-lg border border-border bg-muted/50 p-5 text-sm text-muted-foreground">
          {isThai ? 'ยังไม่มีนักศึกษาที่พร้อมรับการมอบหมายที่ปรึกษา' : 'No students are currently eligible for advisor assignment.'}
        </div>
      ) : (
        <StaffPanel>
          <StaffPanelTitle
            title={isThai ? 'รายชื่อพร้อมรับการมอบหมาย' : 'Eligible advisor-assignment students'}
            description={isThai ? 'รายชื่อนักศึกษาที่พร้อมรับการมอบหมาย' : 'Students eligible for advisor assignment.'}
            action={<DashboardBadge tone="neutral" label={`${students.length} ${isThai ? 'คน' : 'students'}`} />}
          />
          <div className="hidden md:block">
            <DataTable caption={isThai ? 'รายชื่อนักศึกษา' : 'Student roster'}>
              <thead className="bg-muted/40 text-xs font-bold text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">{isThai ? 'นักศึกษา' : 'Student'}</th>
                  <th className="px-4 py-3">{isThai ? 'บริษัท / ตำแหน่ง' : 'Company / position'}</th>
                  <th className="px-4 py-3">{isThai ? 'ช่วงฝึกงาน' : 'Internship period'}</th>
                  <th className="px-4 py-3 text-right">{isThai ? 'สถานะ' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {students.map((student) => (
                  <tr key={student.student_id} className="hover:bg-muted/25">
                    <td className="px-4 py-3"><p className="font-semibold text-foreground">{student.student_name}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{student.student_code || student.student_id}</p></td>
                    <td className="px-4 py-3"><p className="font-medium text-foreground">{student.company_name}</p><p className="mt-1 text-xs text-muted-foreground">{student.position_name}</p></td>
                    <td className="px-4 py-3 text-muted-foreground">{student.start_date || '—'} — {student.end_date || '—'}</td>
                    <td className="px-4 py-3 text-right"><DashboardBadge tone={statusTone(student.internship_status)} label={formatInternshipStatus(student.internship_status, language)} /></td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
          <div className="grid gap-3 md:hidden">
            {students.map((student) => (
              <article key={student.student_id} className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="font-semibold text-foreground">{student.student_name}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{student.student_code || student.student_id}</p></div>
                  <DashboardBadge tone={statusTone(student.internship_status)} label={formatInternshipStatus(student.internship_status, language)} />
                </div>
                <p className="mt-3 text-sm text-foreground">{student.company_name} · {student.position_name}</p>
                <p className="mt-1 text-xs text-muted-foreground">{student.start_date || '—'} — {student.end_date || '—'}</p>
              </article>
            ))}
          </div>
        </StaffPanel>
      )}
    </div>
  )
}
