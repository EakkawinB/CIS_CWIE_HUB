'use client'

import {
  Bell,
  Building2,
  FileCheck2,
  GraduationCap,
  Megaphone,
  ShieldCheck,
  Users,
} from 'lucide-react'

import {
  DashboardButton,
  DashboardPanel,
  DashboardPanelTitle,
  formatNumber,
  DashboardList,
  DashboardModuleHeader,
  DashboardStats,
} from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import type { StatisticsOverviewDto } from '@/src/services/api'

import type { AdminTab } from './admin-types'

export function AdminDashboardOverview({
  statistics,
  summary,
  onNavigate,
}: {
  statistics: StatisticsOverviewDto
  summary: {
    users: number
    announcements: number
    auditLogs: number
  }
  onNavigate: (tab: AdminTab) => void
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'

  const metrics = [
    {
      icon: Users,
      label: isThai ? 'นักศึกษาปีการศึกษาปัจจุบัน' : 'Current-year students',
      value: formatNumber(statistics.total_students, isThai ? 'th' : 'en'),
      detail: isThai ? 'นักศึกษาในปีการศึกษาปัจจุบัน' : 'Students in the current academic year',
      tab: 'users' as AdminTab,
    },
    {
      icon: GraduationCap,
      label: isThai ? 'อาจารย์ที่ปรึกษา' : 'Advisors',
      value: formatNumber(statistics.total_advisors, isThai ? 'th' : 'en'),
      detail: isThai ? 'นับจากบัญชีที่ใช้งาน' : 'Counted from active accounts',
      tab: 'users' as AdminTab,
    },
    {
      icon: Building2,
      label: isThai ? 'บริษัทคู่ความร่วมมือ' : 'Partner companies',
      value: formatNumber(statistics.total_companies, isThai ? 'th' : 'en'),
      detail: isThai ? 'นับจากบริษัทที่เปิดใช้งาน' : 'Counted from active companies',
      tab: 'users' as AdminTab,
    },
    {
      icon: FileCheck2,
      label: isThai ? 'ความครอบคลุมเอกสาร' : 'Document coverage',
      value: `${formatNumber(statistics.completion_rate, isThai ? 'th' : 'en')}%`,
      detail: isThai ? 'ของนักศึกษาปีการศึกษาปัจจุบัน' : 'For the current academic year',
      tab: 'dashboard' as AdminTab,
    },
  ]

  return (
    <div id="admin-dashboard-overview" className="space-y-6">
      <DashboardModuleHeader
        title={isThai ? 'ระบบบริหารโครงสร้างพื้นฐาน CWIE Hub' : 'CWIE Hub System Infrastructure Control'}
        description={isThai ? 'ภาพรวมสำหรับผู้ดูแลระบบ โดยแสดงสถิติและงานที่ต้องดำเนินการ' : 'Administration overview with key metrics and actionable work.'}
        action={
          <div className="flex flex-wrap gap-2">
            <DashboardButton size="lg" onClick={() => onNavigate('users')}>
              <ShieldCheck className="size-4" />
              {isThai ? 'จัดการผู้ใช้' : 'Manage access'}
            </DashboardButton>
            <DashboardButton variant="outline" size="lg" onClick={() => onNavigate('announcements')}>
              <Bell className="size-4" />
              {isThai ? 'ประกาศระบบ' : 'Broadcast'}
            </DashboardButton>
          </div>
        }
      />

      <DashboardStats
        items={metrics.map((metric) => ({
          label: metric.label,
          value: metric.value,
          detail: metric.detail,
          onClick: metric.tab === 'dashboard' ? undefined : () => onNavigate(metric.tab),
        }))}
      />

      <DashboardPanel>
        <DashboardPanelTitle title={isThai ? 'คิวงานผู้ดูแลระบบ' : 'Administration queues'} />
        <DashboardList
          items={[
            { icon: Users, title: isThai ? 'บัญชีผู้ใช้' : 'User accounts', value: summary.users, onClick: () => onNavigate('users') },
            { icon: Megaphone, title: isThai ? 'ประกาศ' : 'Announcements', value: summary.announcements, onClick: () => onNavigate('announcements') },
            { icon: ShieldCheck, title: isThai ? 'เหตุการณ์ตรวจสอบ' : 'Audit events', value: summary.auditLogs, onClick: () => onNavigate('audit-logs') },
          ]}
        />
      </DashboardPanel>
    </div>
  )
}
