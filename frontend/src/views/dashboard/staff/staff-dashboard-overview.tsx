'use client'

import {
  Building2,
  ClipboardCheck,
  GraduationCap,
  Users,
} from 'lucide-react'
import { useEffect, useState } from 'react'

import {
  DashboardPanel,
  DashboardPanelTitle,
  DashboardList,
  DashboardModuleHeader,
  DashboardStats,
} from '@/components/dashboard/dashboard-primitives'
import { registrationReviewApi } from '@/lib/api'
import { useLanguage } from '@/lib/language-context'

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
  // How many registrations wait in the review queue under the Students tab.
  const [pendingRegistrations, setPendingRegistrations] = useState(0)
  useEffect(() => {
    registrationReviewApi.list().then(
      (queue) => setPendingRegistrations(queue.items.length),
      () => {} // no number rather than a wrong one
    )
  }, [])
  const openPositions =
    data.positions?.filter((position) => position.status === 'open').length ?? 0

  const metrics = [
    {
      icon: Building2,
      label: isThai ? 'บริษัทคู่ความร่วมมือ' : 'Partner companies',
      value: data.companies?.length ?? '—',
      detail: isThai ? 'บริษัทที่เปิดให้นักศึกษาสมัคร' : 'Companies open for applications',
    },
    {
      icon: Users,
      label: isThai ? 'นักศึกษาที่มีที่ปรึกษา' : 'Students with advisors',
      value: data.assignments?.length ?? '—',
      detail: isThai ? 'นักศึกษาที่มีอาจารย์ที่ปรึกษาแล้ว' : 'Students with an assigned advisor',
    },
    {
      icon: GraduationCap,
      label: isThai ? 'อาจารย์ที่ปรึกษาที่ใช้งาน' : 'Active advisors',
      value: data.activeAdvisors?.length ?? '—',
      detail: isThai ? 'อาจารย์ที่ปรึกษาที่ใช้งานอยู่' : 'Advisors currently available',
    },
    {
      icon: ClipboardCheck,
      label: isThai ? 'ตำแหน่งที่เปิด' : 'Open positions',
      value: data.positions ? openPositions : '—',
      detail: isThai ? 'ตำแหน่งที่รับสมัครอยู่' : 'Positions currently accepting applications',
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
      title: isThai ? 'ใบสมัครและนัดสัมภาษณ์' : 'Applications & interviews',
      detail: isThai
        ? 'คิวใบสมัคร การนัดสัมภาษณ์ และผล'
        : 'The application queue, interviews and results.',
    },
  ]

  return (
    <div id="staff-dashboard-overview" className="space-y-6">
      <DashboardModuleHeader
        title={displayName || (isThai ? 'สวัสดีเจ้าหน้าที่' : 'Welcome, staff')}
        description={isThai ? 'ภาพรวมบริษัท นักศึกษา ตำแหน่งฝึกงาน และงานที่ต้องดำเนินการ' : 'An overview of companies, students, positions, and actionable work.'}
      />

      <DashboardStats items={metrics.map(({ label, value, detail }) => ({ label, value, detail }))} />

      <DashboardPanel>
        <DashboardPanelTitle title={isThai ? 'งานที่ต้องดำเนินการ' : 'Work areas'} />
        <DashboardList
          items={moduleCards.map((item) => ({
            title: item.title,
            detail: item.detail,
            value:
              item.tab === 'students' && pendingRegistrations
                ? isThai ? `${pendingRegistrations} คำขอรอตรวจ` : `${pendingRegistrations} pending`
                : undefined,
            onClick: () => onNavigate(item.tab),
          }))}
        />
      </DashboardPanel>
    </div>
  )
}
