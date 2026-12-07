'use client'

import { Award, BarChart3, Calendar, Settings } from 'lucide-react'

import { DashboardBadge } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'

import {
  StaffModuleHeader,
  StaffPanel,
  StaffPanelTitle,
} from './staff-module-primitives'

function StaffCapabilityNotice({
  title,
  description,
  icon: Icon,
}: {
  title: string
  description: string
  icon: typeof Calendar
}) {
  return (
    <div className="rounded-2xl border border-dashed border-primary/25 bg-primary/5 p-5">
      <div className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-card text-primary ring-1 ring-primary/15">
          <Icon className="size-5" />
        </span>
        <div>
          <DashboardBadge tone="warning" label="Capability notice" />
          <h3 className="mt-3 font-display text-lg font-bold text-foreground">{title}</h3>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
        </div>
      </div>
    </div>
  )
}

export function StaffExaminationModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  return (
    <div id="staff-examination-module" className="space-y-6">
      <StaffModuleHeader title={isThai ? 'การสอบและการจัดห้องสอบ' : 'Examinations & Room Planning'} description={isThai ? 'ข้อมูลการสอบจะแสดงเมื่อมี endpoint ที่ตรวจสอบข้อมูลได้' : 'Examination records will appear when a verified endpoint is available.'} />
      <StaffPanel>
        <StaffPanelTitle title={isThai ? 'ความพร้อมของข้อมูล' : 'Data availability'} />
        <StaffCapabilityNotice icon={Calendar} title={isThai ? 'ยังไม่มีข้อมูลการสอบ' : 'No examination data'} description={isThai ? 'backend ยังไม่มี endpoint สำหรับห้องสอบ คณะกรรมการ ตารางสอบ หรือการรายงานตัวของนักศึกษา' : 'The backend does not expose rooms, committees, schedules, or student check-in records.'} />
      </StaffPanel>
    </div>
  )
}

export function StaffEvaluationModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  return (
    <div id="staff-evaluation-module" className="space-y-6">
      <StaffModuleHeader title={isThai ? 'การประเมินผลการฝึกงาน' : 'Workplace Evaluation'} description={isThai ? 'รอบประเมินและผลคะแนนจะแสดงเมื่อมี endpoint ที่ตรวจสอบข้อมูลได้' : 'Evaluation cycles and results will appear when a verified endpoint is available.'} />
      <StaffPanel>
        <StaffPanelTitle title={isThai ? 'ความพร้อมของข้อมูล' : 'Data availability'} />
        <StaffCapabilityNotice icon={Award} title={isThai ? 'ยังไม่มีผลการประเมิน' : 'No evaluation records'} description={isThai ? 'backend ยังไม่มี endpoint สำหรับรอบประเมิน ผู้สมัคร หรือคะแนนของนักศึกษา' : 'The backend does not expose evaluation cycles, candidates, or scores.'} />
      </StaffPanel>
    </div>
  )
}

export function StaffReportsModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  return (
    <div id="staff-reports-module" className="space-y-6">
      <StaffModuleHeader title={isThai ? 'รายงานและการส่งออกข้อมูล' : 'Reports & Exports'} description={isThai ? 'รายงานเฉพาะเจ้าหน้าที่จะแสดงเมื่อมี endpoint ที่ตรวจสอบข้อมูลได้' : 'Staff-specific reports will appear when a verified endpoint is available.'} />
      <StaffPanel>
        <StaffPanelTitle title={isThai ? 'ความพร้อมของข้อมูล' : 'Data availability'} />
        <StaffCapabilityNotice icon={BarChart3} title={isThai ? 'ยังไม่มีรายงานสำหรับเจ้าหน้าที่' : 'No staff reports'} description={isThai ? 'สถิติสาธารณะไม่ถูกใช้แทนรายงานสำหรับเจ้าหน้าที่ และไม่มีไฟล์ส่งออกจำลอง' : 'Public statistics are not substituted for staff reports, and no mock export is generated.'} />
      </StaffPanel>
    </div>
  )
}

export function StaffSettingsModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  return (
    <div id="staff-settings-module" className="space-y-6">
      <StaffModuleHeader title={isThai ? 'การตั้งค่าระบบ' : 'System Settings'} description={isThai ? 'การตั้งค่าเฉพาะเจ้าหน้าที่จะแสดงเมื่อมี endpoint ที่ตรวจสอบข้อมูลได้' : 'Staff-scoped settings will appear when a verified endpoint is available.'} />
      <StaffPanel>
        <StaffPanelTitle title={isThai ? 'ความพร้อมของข้อมูล' : 'Data availability'} />
        <StaffCapabilityNotice icon={Settings} title={isThai ? 'ยังไม่มีข้อมูลตั้งค่าระบบ' : 'System configuration is unavailable'} description={isThai ? 'backend ยังไม่มี endpoint สำหรับอ่านหรือบันทึกค่าตั้งค่า และไม่มีค่าตั้งต้นจากต้นแบบ' : 'The backend does not expose staff configuration reads or writes, and no prototype defaults are applied.'} />
      </StaffPanel>
    </div>
  )
}
