'use client'

import { Calendar, CheckCircle2, Download, UploadCloud } from 'lucide-react'

import { useLanguage } from '@/lib/language-context'

import {
  StudentDisabledButton,
  StudentEmptyModule,
  StudentModuleHeader,
  StudentPanel,
  StudentPanelTitle,
} from './student-module-primitives'

export function StudentExaminationModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="student-examination-module" className="space-y-6">
      <StudentModuleHeader
        title={
          isThai
            ? 'การสอบปากเปล่าและการประเมินผล'
            : 'Oral Defense & Examination'
        }
        description={
          isThai
            ? 'โครงสร้างสำหรับกำหนดการสอบ ห้องสอบ คณะกรรมการ และเอกสารประกอบการสอบ'
            : 'Reference structure for defense schedule, room, committee, check-in, and materials.'
        }
        action={
          <StudentDisabledButton
            title={isThai ? 'ยังไม่มี endpoint ข้อมูลการสอบ' : 'No student examination endpoint'}
          >
            <CheckCircle2 className="size-4" />
            {isThai ? 'รายงานตัว' : 'Check in'}
          </StudentDisabledButton>
        }
      />

      <StudentPanel>
        <StudentPanelTitle
          title={isThai ? 'ข้อมูลการสอบ' : 'Examination information'}
          description={
            isThai
              ? 'ค่าจะแสดงเมื่อมีตารางสอบและคณะกรรมการจาก API จริง'
              : 'Schedule and committee values will appear from a live examination endpoint.'
          }
          action={<Calendar className="size-5 text-primary" />}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            {
              label: isThai ? 'วันและเวลา' : 'Date and time',
              icon: Calendar,
            },
            {
              label: isThai ? 'ห้องสอบ / สถานที่' : 'Room and venue',
              icon: Calendar,
            },
            {
              label: isThai ? 'คณะกรรมการสอบ' : 'Examination committee',
              icon: CheckCircle2,
            },
            {
              label: isThai ? 'เอกสารประกอบการสอบ' : 'Supporting materials',
              icon: UploadCloud,
            },
          ].map((field) => {
            const Icon = field.icon
            return (
              <div
                key={field.label}
                className="rounded-2xl border border-dashed border-border bg-muted/30 p-4"
              >
                <div className="flex items-center gap-2">
                  <Icon className="size-4 text-muted-foreground" />
                  <p className="text-xs font-semibold text-muted-foreground">
                    {field.label}
                  </p>
                </div>
                <p className="mt-3 font-display text-xl font-bold text-foreground">—</p>
              </div>
            )
          })}
        </div>
      </StudentPanel>

      <StudentEmptyModule
        title={isThai ? 'ยังไม่มีข้อมูลการสอบจากระบบ' : 'Examination data is not available'}
        description={
          isThai
            ? 'ยังไม่มี endpoint สำหรับตารางสอบ รายงานตัว หรือเอกสารประกอบการสอบของนักศึกษา'
            : 'No student-scoped endpoint currently exposes schedules, check-in state, or examination materials.'
        }
      />

      <div className="flex flex-wrap gap-2">
        <StudentDisabledButton
          title={isThai ? 'ยังไม่มี endpoint อัปโหลดเอกสารสอบ' : 'No exam-material upload endpoint'}
        >
          <UploadCloud className="size-4" />
          {isThai ? 'อัปโหลดเอกสาร' : 'Upload materials'}
        </StudentDisabledButton>
        <StudentDisabledButton
          title={isThai ? 'ยังไม่มี endpoint ดาวน์โหลดเอกสารสอบ' : 'No exam-material download endpoint'}
        >
          <Download className="size-4" />
          {isThai ? 'ดาวน์โหลดแบบฟอร์ม' : 'Download template'}
        </StudentDisabledButton>
      </div>
    </div>
  )
}
