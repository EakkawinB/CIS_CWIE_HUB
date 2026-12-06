'use client'

import { CheckCircle2, Clock, RefreshCw, UserCheck } from 'lucide-react'

import { useLanguage } from '@/lib/language-context'

import {
  StudentDisabledButton,
  StudentEmptyModule,
  StudentModuleHeader,
  StudentPanel,
  StudentPanelTitle,
} from './student-module-primitives'

export function StudentMatchingModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  const stages = [
    isThai ? 'ยื่นใบสมัคร' : 'Applied',
    isThai ? 'นัดสัมภาษณ์' : 'Interview',
    isThai ? 'ยืนยันนัด' : 'Confirmed',
    isThai ? 'รอผล' : 'Waiting result',
    isThai ? 'บริษัทตอบรับ' : 'Accepted',
    isThai ? 'เข้าฝึกงาน' : 'Placed',
  ]

  return (
    <div id="student-matching-module" className="space-y-6">
      <StudentModuleHeader
        title={
          isThai
            ? 'สถานะการจับคู่ตำแหน่งฝึกงาน'
            : 'Co-op Position Matching Status'
        }
        description={
          isThai
            ? 'โครงสร้างขั้นตอนการสมัคร สัมภาษณ์ และการยืนยันเข้าฝึกงาน'
            : 'Application, interview, and placement confirmation workflow.'
        }
        action={
          <StudentDisabledButton
            title={isThai ? 'ยังไม่มีข้อมูล matching ที่พร้อมใช้งาน' : 'Matching data is not ready'}
          >
            <RefreshCw className="size-4" />
            {isThai ? 'รีเฟรชสถานะ' : 'Refresh status'}
          </StudentDisabledButton>
        }
      />

      <StudentPanel>
        <StudentPanelTitle
          title={isThai ? 'ขั้นตอนการจับคู่' : 'Matching workflow'}
          description={
            isThai
              ? 'แสดงโครงสร้างขั้นตอนจากต้นแบบ โดยยังไม่ใส่สถานะจำลอง'
              : 'Reference workflow structure without simulated stage state.'
          }
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {stages.map((stage, index) => (
            <div
              key={stage}
              className="rounded-xl border border-dashed border-border bg-muted/30 p-3 text-center"
            >
              <span className="mx-auto grid size-8 place-items-center rounded-lg bg-card text-muted-foreground ring-1 ring-border">
                {index === 0 ? (
                  <UserCheck className="size-4" />
                ) : index === stages.length - 1 ? (
                  <CheckCircle2 className="size-4" />
                ) : (
                  <Clock className="size-4" />
                )}
              </span>
              <p className="mt-2 text-xs font-semibold text-foreground">{stage}</p>
              <p className="mt-1 text-[10px] text-muted-foreground">
                {isThai ? 'รอข้อมูล' : 'Awaiting data'}
              </p>
            </div>
          ))}
        </div>
      </StudentPanel>

      <StudentEmptyModule
        title={isThai ? 'ยังไม่มีสถานะการจับคู่จาก API' : 'Matching status is not available from the API'}
        description={
          isThai
            ? 'เส้นทาง matching ยังไม่ให้ข้อมูลที่ตรวจสอบได้ จึงไม่แสดงบริษัท ตำแหน่ง วันสัมภาษณ์ หรือสถานะการตอบรับที่เดาได้'
            : 'The matching route is not returning verifiable records, so no company, position, interview, or acceptance state is inferred.'
        }
      />
    </div>
  )
}
