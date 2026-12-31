'use client'

import { BriefcaseBusiness, Clock, Users } from 'lucide-react'

import {
  DashboardPanel,
  DashboardPanelTitle,
  DashboardList,
  DashboardModuleHeader,
  DashboardStats,
} from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import type { MentorProfileResponseDto } from '@/src/services/api'

import type { MentorTab } from './mentor-types'
import { MentorVisitCard } from './mentor-visit-card'


export function MentorDashboardOverview({ profile, authEmail, studentsCount, pendingTimesheetsCount, evaluationsCount, moduleErrors, onNavigate }: { profile: MentorProfileResponseDto; authEmail: string; studentsCount: number; pendingTimesheetsCount: number; evaluationsCount: number; moduleErrors: { students: string | null; timesheets: string | null; evaluations: string | null }; onNavigate: (tab: MentorTab) => void }) {
  const { language } = useLanguage(); const isThai = language === 'th'
  const displayName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim()
  const unavailable = isThai ? 'โหลดข้อมูลไม่สำเร็จ' : 'Data unavailable'

  return (
    <div id="mentor-dashboard-overview" className="space-y-6">
      <DashboardModuleHeader
        title={displayName || (isThai ? 'สวัสดีพี่เลี้ยง' : 'Welcome, mentor')}
        description={authEmail}
      />

      <DashboardPanel>
        <DashboardPanelTitle title={isThai ? 'งานในความดูแล' : 'Your work'} />
        <DashboardList
          items={[
            {
              icon: Clock,
              title: isThai ? 'ใบลงเวลารอตรวจ' : 'Timesheets awaiting review',
              value: moduleErrors.timesheets ? unavailable : `${pendingTimesheetsCount} ${isThai ? 'ฉบับ' : 'pending'}`,
              onClick: () => onNavigate('timesheets-review'),
            },
            {
              icon: Users,
              title: isThai ? 'นักศึกษาในความดูแล' : 'Supervised students',
              value: moduleErrors.students ? unavailable : `${studentsCount} ${isThai ? 'คน' : 'students'}`,
              onClick: () => onNavigate('students'),
            },
            {
              icon: BriefcaseBusiness,
              title: isThai ? 'การประเมินผลการปฏิบัติงาน' : 'Workplace evaluations',
              value: moduleErrors.evaluations ? unavailable : `${evaluationsCount} ${isThai ? 'รายการ' : 'records'}`,
              onClick: () => onNavigate('evaluation'),
            },
          ]}
        />
      </DashboardPanel>

      <MentorVisitCard />

      <DashboardStats
        items={[
          {
            label: isThai ? 'สถานะโปรไฟล์' : 'Profile status',
            value: isThai ? 'พร้อมใช้งาน' : 'Live',
            detail: isThai ? 'ข้อมูลโปรไฟล์ที่บันทึกไว้' : 'Saved profile details',
          },
          {
            label: isThai ? 'ขอบเขตปีการศึกษา' : 'Academic-year scope',
            value: profile.academic_year_id ? (isThai ? 'กำหนดแล้ว' : 'Linked') : (isThai ? 'ไม่ระบุ' : 'Not specified'),
            detail: isThai ? 'จากโปรไฟล์พี่เลี้ยง' : 'From mentor profile',
          },
        ]}
      />
    </div>
  )
}
