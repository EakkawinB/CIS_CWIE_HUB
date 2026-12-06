'use client'

import { Download, FileSpreadsheet, UploadCloud } from 'lucide-react'

import { useLanguage } from '@/lib/language-context'

import {
  StudentDisabledButton,
  StudentEmptyModule,
  StudentModuleHeader,
  StudentPanel,
  StudentPanelTitle,
} from './student-module-primitives'

export function StudentTimesheetsModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="student-timesheets-module" className="space-y-6">
      <StudentModuleHeader
        title={
          isThai
            ? 'ใบลงเวลาการทำงานรายสัปดาห์'
            : 'Weekly Timesheets & Clocking Logs'
        }
        description={
          isThai
            ? 'โครงสร้างสำหรับอัปโหลด ตรวจสอบและติดตามการอนุมัติใบลงเวลา'
            : 'Reference structure for uploading and tracking signed timesheet approvals.'
        }
        action={
          <StudentDisabledButton
            title={isThai ? 'ยังไม่มี endpoint สำหรับใบลงเวลา' : 'No student timesheet endpoint'}
          >
            <UploadCloud className="size-4" />
            {isThai ? 'อัปโหลดใบลงเวลา' : 'Upload timesheet'}
          </StudentDisabledButton>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(19rem,0.65fr)]">
        <StudentPanel>
          <StudentPanelTitle
            title={isThai ? 'ประวัติใบลงเวลา' : 'Submitted timesheets'}
            description={
              isThai
                ? 'จะแสดงรายการและชั่วโมงที่อนุมัติเมื่อมี endpoint สำหรับนักศึกษา'
                : 'Approved records and hour totals will appear with a student-scoped endpoint.'
            }
          />
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">{isThai ? 'สัปดาห์' : 'Week'}</th>
                  <th className="px-4 py-3">{isThai ? 'ช่วงวันที่' : 'Period'}</th>
                  <th className="px-4 py-3">{isThai ? 'ชั่วโมง' : 'Hours'}</th>
                  <th className="px-4 py-3 text-right">{isThai ? 'สถานะ' : 'Status'}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={4} className="p-0">
                    <StudentEmptyModule
                      compact
                      title={isThai ? 'ยังไม่มีข้อมูลใบลงเวลา' : 'No timesheet records'}
                      description={
                        isThai
                          ? 'backend ยังไม่มี endpoint สำหรับส่ง อ่าน หรืออนุมัติใบลงเวลาของนักศึกษา'
                          : 'The backend does not yet expose student timesheet submission, listing, or approval.'
                      }
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </StudentPanel>

        <StudentPanel>
          <StudentPanelTitle
            title={isThai ? 'แบบฟอร์มใบลงเวลา' : 'Timesheet template'}
            description={
              isThai
                ? 'ปุ่มดาวน์โหลดจะเปิดเมื่อมีไฟล์แบบฟอร์มจาก backend'
                : 'Download unlocks when the backend exposes an official template.'
            }
          />
          <button
            type="button"
            disabled
            className="flex w-full cursor-not-allowed items-center justify-between rounded-xl border border-border bg-muted/50 p-4 text-left opacity-70"
          >
            <span className="flex min-w-0 items-center gap-3">
              <FileSpreadsheet className="size-5 shrink-0 text-muted-foreground" />
              <span className="truncate text-sm font-semibold text-muted-foreground">
                Weekly_Timesheet_Blank.xlsx
              </span>
            </span>
            <Download className="size-4 shrink-0 text-muted-foreground" />
          </button>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            {isThai
              ? 'ไม่มีไฟล์ตัวอย่างหรือข้อมูลจำลองในหน้านี้'
              : 'No sample file or placeholder record is shown.'}
          </p>
        </StudentPanel>
      </div>
    </div>
  )
}
