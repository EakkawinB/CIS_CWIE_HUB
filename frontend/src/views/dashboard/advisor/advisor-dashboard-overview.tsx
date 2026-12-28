'use client'

import {
  ArrowRight,
  BookOpen,
} from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DashboardPanel,
  DashboardPanelTitle,
  DashboardList,
  DashboardModuleHeader,
  DashboardStats,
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

  return (
    <div id="advisor-dashboard-overview" className="space-y-6">
      <DashboardModuleHeader
        title={displayName || (isThai ? 'สวัสดีอาจารย์' : 'Welcome, advisor')}
        description={
          profile.department ||
          (isThai ? 'ติดตามนักศึกษาในความดูแล บริษัท ตำแหน่ง และช่วงการฝึกงาน' : 'Track supervised students, partner companies, positions, and internship periods.')
        }
      />

      <DashboardStats
        items={[
          { label: isThai ? 'นักศึกษาในความดูแล' : 'Assigned students', value: students.length, onClick: () => onNavigate('students') },
          { label: isThai ? 'เข้าฝึกงานแล้ว' : 'Placed', value: placed },
          { label: isThai ? 'ปิดการฝึกงาน' : 'Closed', value: closed },
          { label: isThai ? 'บริษัทในความดูแล' : 'Partner companies', value: companies },
        ]}
      />

      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(20rem,0.75fr)]">
        <DashboardPanel>
          <DashboardPanelTitle
            title={isThai ? 'นักศึกษาในความดูแล' : 'Supervised students'}
            action={<DashboardButton variant="ghost" size="sm" onClick={() => onNavigate('students')}>{isThai ? 'ดูทั้งหมด' : 'View all'}<ArrowRight className="size-4" /></DashboardButton>}
          />
          {students.length === 0 ? (
            <p className="text-sm text-muted-foreground">{isThai ? 'ยังไม่มีนักศึกษาในความดูแล' : 'No students are assigned to you yet.'}</p>
          ) : (
            <DashboardList
              items={students.slice(0, 5).map((student) => ({
                title: student.student_name,
                detail: `${student.company_name} · ${student.position_name}`,
                value: <DashboardBadge tone="neutral" label={formatInternshipStatus(student.internship_status, language)} />,
              }))}
            />
          )}
        </DashboardPanel>

        <DashboardPanel className="min-w-0">
          <DashboardPanelTitle title={isThai ? 'งานตรวจ' : 'Review work'} />
          <DashboardList
            items={[
              {
                icon: BookOpen,
                title: isThai ? 'ตรวจบันทึกประจำสัปดาห์' : 'Weekly diary review',
                detail: isThai ? 'เปิดคิวเพื่อดูบันทึกที่รอตรวจ' : 'Open the queue to see pending diaries.',
                onClick: () => onNavigate('diary-review'),
              },
            ]}
          />
        </DashboardPanel>
      </div>
    </div>
  )
}
