'use client'

import {
  Award,
  BarChart3,
  Calendar,
  Download,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'

import {
  StaffDisabledButton,
  StaffEmptyModule,
  StaffModuleHeader,
  StaffPanel,
  StaffPanelTitle,
} from './staff-module-primitives'

export function StaffExaminationModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="staff-examination-module" className="space-y-6">
      <StaffModuleHeader
        title={isThai ? 'การสอบและการจัดห้องสอบ' : 'Examinations & Room Planning'}
        description={
          isThai
            ? 'โครงสร้างห้องสอบ ตารางสอบ คณะกรรมการ และการรายงานตัวตามต้นแบบ'
            : 'Reference structure for rooms, schedules, committees, and check-in.'
        }
        action={
          <StaffDisabledButton
            title={isThai ? 'ยังไม่มี endpoint การสอบ' : 'No examination endpoint'}
          >
            <Calendar className="size-4" />
            {isThai ? 'สร้างห้องสอบ' : 'Create room'}
          </StaffDisabledButton>
        }
      />
      <StaffPanel>
        <StaffPanelTitle
          title={isThai ? 'ภาพรวมการสอบ' : 'Examination overview'}
          description={
            isThai
              ? 'ค่าทั้งหมดจะมาจากตารางสอบจริงเมื่อ backend รองรับ'
              : 'All values will come from live examination schedules when supported.'
          }
        />
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            isThai ? 'ห้องสอบ' : 'Rooms',
            isThai ? 'รอบสอบ' : 'Sessions',
            isThai ? 'ผู้สมัคร' : 'Candidates',
          ].map((label) => (
            <div
              key={label}
              className="rounded-xl border border-dashed border-border bg-muted/30 p-5 text-center"
            >
              <p className="text-xs font-semibold text-muted-foreground">{label}</p>
              <p className="mt-3 font-display text-2xl font-bold text-foreground">—</p>
            </div>
          ))}
        </div>
      </StaffPanel>
      <StaffEmptyModule
        title={isThai ? 'ยังไม่มีข้อมูลการสอบ' : 'No examination data'}
        description={
          isThai
            ? 'backend ยังไม่มี endpoint สำหรับห้องสอบ คณะกรรมการ ตารางสอบ หรือการรายงานตัวของนักศึกษา'
            : 'The backend does not expose rooms, committees, schedules, or student check-in records.'
        }
      />
    </div>
  )
}

export function StaffEvaluationModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="staff-evaluation-module" className="space-y-6">
      <StaffModuleHeader
        title={isThai ? 'การประเมินผลการฝึกงาน' : 'Workplace Evaluation'}
        description={
          isThai
            ? 'โครงสร้างการประเมินกลางภาค/สิ้นสุดและการรวมผลคะแนนตามต้นแบบ'
            : 'Reference structure for midterm/final evaluation and score aggregation.'
        }
        action={
          <StaffDisabledButton
            title={isThai ? 'ยังไม่มี endpoint การประเมิน' : 'No evaluation endpoint'}
          >
            <Award className="size-4" />
            {isThai ? 'เปิดรอบประเมิน' : 'Open cycle'}
          </StaffDisabledButton>
        }
      />
      <StaffPanel>
        <StaffPanelTitle
          title={isThai ? 'เกณฑ์การประเมิน' : 'Evaluation criteria'}
          description={
            isThai
              ? 'โครงสร้างพร้อมค่าว่าง ไม่มีคะแนนตัวอย่างจากต้นแบบ'
              : 'Structure only; no prototype scores are displayed.'
          }
        />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            isThai ? 'ความเป็นมืออาชีพ' : 'Professionalism',
            isThai ? 'ความสามารถเชิงเทคนิค' : 'Technical competence',
            isThai ? 'การทำงานร่วมกัน' : 'Collaboration',
            isThai ? 'คุณภาพงาน' : 'Deliverable quality',
          ].map((label) => (
            <div
              key={label}
              className="rounded-xl border border-dashed border-border bg-muted/30 p-4"
            >
              <p className="text-xs font-semibold text-muted-foreground">{label}</p>
              <p className="mt-3 font-display text-2xl font-bold text-foreground">—</p>
            </div>
          ))}
        </div>
      </StaffPanel>
      <StaffEmptyModule
        title={isThai ? 'ยังไม่มีผลการประเมิน' : 'No evaluation records'}
        description={
          isThai
            ? 'backend ยังไม่มี endpoint สำหรับรอบประเมิน ผู้สมัคร หรือคะแนนของนักศึกษา'
            : 'The backend does not expose evaluation cycles, candidates, or scores.'
        }
      />
    </div>
  )
}

export function StaffReportsModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="staff-reports-module" className="space-y-6">
      <StaffModuleHeader
        title={isThai ? 'รายงานและการส่งออกข้อมูล' : 'Reports & Exports'}
        description={
          isThai
            ? 'โครงสร้างรายงานรายนักศึกษา หลักสูตร และช่วงเวลา พร้อมการส่งออกตามต้นแบบ'
            : 'Reference structure for student, cohort, and period reports with export actions.'
        }
        action={
          <StaffDisabledButton
            title={isThai ? 'ยังไม่มี endpoint รายงาน' : 'No staff report endpoint'}
          >
            <Download className="size-4" />
            {isThai ? 'ส่งออกรายงาน' : 'Export report'}
          </StaffDisabledButton>
        }
      />
      <StaffPanel>
        <StaffPanelTitle
          title={isThai ? 'ตัวกรองรายงาน' : 'Report filters'}
          description={
            isThai
              ? 'เลือกช่วงข้อมูลได้เมื่อ backend มีข้อมูลรายงานจริง'
              : 'Filters activate when live report records are available.'
          }
          action={<BarChart3 className="size-5 text-primary" />}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            isThai ? 'นักศึกษา' : 'Student',
            isThai ? 'หลักสูตร' : 'Curriculum',
            isThai ? 'ช่วงเวลา' : 'Period',
          ].map((label) => (
            <button
              key={label}
              type="button"
              disabled
              className="rounded-xl border border-dashed border-border bg-muted/30 p-4 text-left text-xs font-semibold text-muted-foreground opacity-70"
            >
              {label}: —
            </button>
          ))}
        </div>
      </StaffPanel>
      <StaffEmptyModule
        title={isThai ? 'ยังไม่มีรายงานข้อมูลสำหรับเจ้าหน้าที่' : 'No staff reports'}
        description={
          isThai
            ? 'สถิติสาธารณะไม่ถูกใช้แทนรายงานสำหรับเจ้าหน้าที่ และไม่มีไฟล์ส่งออกจำลอง'
            : 'Public statistics are not substituted for staff reports, and no mock export is generated.'
        }
      />
    </div>
  )
}

export function StaffSettingsModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="staff-settings-module" className="space-y-6">
      <StaffModuleHeader
        title={isThai ? 'การตั้งค่าระบบ' : 'System Settings'}
        description={
          isThai
            ? 'โครงสร้างสำหรับ maintenance, SSO, อีเมล และนโยบายไฟล์ตามต้นแบบ'
            : 'Reference structure for maintenance, SSO, email, and file policies.'
        }
        action={
          <StaffDisabledButton
            title={isThai ? 'ยังไม่มี endpoint ตั้งค่าระบบ' : 'No staff settings endpoint'}
          >
            <Settings className="size-4" />
            {isThai ? 'บันทึกการตั้งค่า' : 'Save settings'}
          </StaffDisabledButton>
        }
      />
      <StaffPanel>
        <StaffPanelTitle
          title={isThai ? 'นโยบายระบบ' : 'System policies'}
          action={<SlidersHorizontal className="size-5 text-primary" />}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            isThai ? 'โหมดบำรุงรักษา' : 'Maintenance mode',
            isThai ? 'KMUTNB ICIT SSO' : 'KMUTNB ICIT SSO',
            isThai ? 'โดเมนอีเมลที่อนุญาต' : 'Allowed email domains',
            isThai ? 'อายุ OTP / session' : 'OTP / session lifetime',
          ].map((label) => (
            <div
              key={label}
              className="flex items-center justify-between rounded-xl border border-dashed border-border bg-muted/30 p-4"
            >
              <span className="text-sm font-semibold text-muted-foreground">{label}</span>
              <span className="rounded-full bg-card px-2.5 py-1 text-[10px] font-bold text-muted-foreground ring-1 ring-border">
                —
              </span>
            </div>
          ))}
        </div>
      </StaffPanel>
      <StaffEmptyModule
        title={isThai ? 'ยังไม่มีข้อมูลตั้งค่าระบบ' : 'System configuration is unavailable'}
        description={
          isThai
            ? 'backend ยังไม่มี endpoint สำหรับอ่านหรือบันทึกค่าตั้งค่า และไม่มีค่าตั้งต้นจากต้นแบบ'
            : 'The backend does not expose staff configuration reads or writes, and no prototype defaults are applied.'
        }
      />
    </div>
  )
}
