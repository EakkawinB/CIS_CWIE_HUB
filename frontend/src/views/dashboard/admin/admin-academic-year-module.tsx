'use client'

import { Calendar, GraduationCap } from 'lucide-react'

import { DashboardBadge } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'

import {
  AdminModuleHeader,
  AdminPanel,
  AdminPanelTitle,
} from './admin-module-primitives'

export function AdminAcademicYearModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="admin-academic-year-module" className="space-y-6">
      <AdminModuleHeader
        title={isThai ? 'ปีการศึกษาและวงจรชีวิตหลักสูตร' : 'Academic Cohort & Co-op Lifecycle'}
        description={isThai ? 'สถานะปีการศึกษาและรอบการส่งข้อมูลจะแสดงจากข้อมูลที่ตรวจสอบได้เท่านั้น' : 'Academic-session and submission-cycle status will be shown only from verifiable records.'}
      />

      <AdminPanel>
        <AdminPanelTitle
          title={isThai ? 'ข้อมูลปีการศึกษา' : 'Academic-session data'}
          description={isThai ? 'โมดูลนี้ยังไม่มี endpoint ที่เชื่อมต่อข้อมูลได้' : 'This module has no connected data endpoint yet.'}
          action={<Calendar className="size-5 text-primary" />}
        />
        <div className="flex flex-col gap-4 rounded-2xl border border-dashed border-primary/25 bg-primary/5 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span className="grid size-12 place-items-center rounded-xl bg-card text-primary ring-1 ring-primary/15">
              <GraduationCap className="size-5" />
            </span>
            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                {isThai ? 'ความพร้อมของข้อมูล' : 'Data availability'}
              </p>
              <p className="mt-1 font-display text-xl font-bold text-foreground">
                {isThai ? 'รอข้อมูลปีการศึกษา' : 'Awaiting academic-session data'}
              </p>
            </div>
          </div>
          <DashboardBadge tone="warning" label={isThai ? 'รอข้อมูลระบบ' : 'Awaiting data'} />
        </div>
        <p className="mt-4 text-sm leading-6 text-muted-foreground">
          {isThai
            ? 'ชื่อปีการศึกษา รอบการส่งข้อมูล สถานะล็อก และข้อมูลหลักสูตรจะปรากฏที่นี่เมื่อมี API จริงที่ผ่านการตรวจสอบ'
            : 'Academic-session names, submission gates, lock states, and curriculum records will appear here when a verified API is available.'}
        </p>
      </AdminPanel>
    </div>
  )
}
