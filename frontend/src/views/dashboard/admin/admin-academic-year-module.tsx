'use client'

import { GraduationCap } from 'lucide-react'

import { DashboardNotAvailable } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'

import { AdminModuleHeader } from './admin-module-primitives'

export function AdminAcademicYearModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="admin-academic-year-module" className="space-y-6">
      <AdminModuleHeader
        title={isThai ? 'ปีการศึกษาและวงจรชีวิตหลักสูตร' : 'Academic Cohort & Co-op Lifecycle'}
        description={isThai ? 'สถานะปีการศึกษาและรอบการส่งข้อมูลจะแสดงจากข้อมูลที่ตรวจสอบได้เท่านั้น' : 'Academic-session and submission-cycle status will be shown only from verifiable records.'}
      />

      <DashboardNotAvailable
        icon={GraduationCap}
        title={isThai ? 'ยังไม่มีข้อมูลปีการศึกษา' : 'No academic-session data'}
        description={
          isThai
            ? 'ชื่อปีการศึกษา รอบการส่งข้อมูล สถานะล็อก และข้อมูลหลักสูตรจะปรากฏที่นี่เมื่อมีข้อมูล'
            : 'Academic-session names, submission windows, lock states, and curriculum records will appear here when available.'
        }
      />
    </div>
  )
}
