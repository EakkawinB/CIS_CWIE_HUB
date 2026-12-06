'use client'

import {
  Award,
  Clock,
  Download,
  FileSpreadsheet,
  PenTool,
  Save,
  Users,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'

import {
  MentorDisabledButton,
  MentorEmptyModule,
  MentorModuleHeader,
  MentorPanel,
  MentorPanelTitle,
} from './mentor-module-primitives'

export function MentorStudentsModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="mentor-students-module" className="space-y-6">
      <MentorModuleHeader
        title={isThai ? 'นักศึกษาฝึกงานในความดูแล' : 'Supervised Intern Roster'}
        description={
          isThai
            ? 'โครงสร้างรายชื่อ ตำแหน่ง ช่วงฝึกงาน และชั่วโมงสะสมตามต้นแบบ'
            : 'Reference roster structure for interns, positions, training periods, and hours.'
        }
        action={
          <MentorDisabledButton
            title={isThai ? 'ยังไม่มี endpoint รายชื่อนักศึกษาของพี่เลี้ยง' : 'No mentor-scoped student endpoint'}
          >
            <Users className="size-4" />
            {isThai ? 'เปิดรายชื่อ' : 'Open roster'}
          </MentorDisabledButton>
        }
      />

      <MentorPanel>
        <MentorPanelTitle
          title={isThai ? 'รายชื่อนักศึกษา' : 'Company intern roster'}
          description={
            isThai
              ? 'รายการจะปรากฏเมื่อ backend มี endpoint ที่จำกัดขอบเขตพี่เลี้ยง'
              : 'Rows will appear when the backend exposes a mentor-scoped roster.'
          }
        />
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[620px] text-left text-xs">
            <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
              <tr>
                <th className="px-4 py-3">{isThai ? 'นักศึกษา' : 'Intern'}</th>
                <th className="px-4 py-3">{isThai ? 'ตำแหน่ง' : 'Position'}</th>
                <th className="px-4 py-3">{isThai ? 'ช่วงฝึกงาน' : 'Period'}</th>
                <th className="px-4 py-3 text-right">{isThai ? 'ชั่วโมง' : 'Hours'}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={4} className="p-0">
                  <MentorEmptyModule
                    title={isThai ? 'ยังไม่มีรายชื่อนักศึกษาของพี่เลี้ยง' : 'No mentor-scoped students'}
                    description={
                      isThai
                        ? 'backend ยังไม่มี endpoint สำหรับนักศึกษาที่พี่เลี้ยงคนนี้ดูแล'
                        : 'The backend does not yet expose students assigned to this mentor.'
                    }
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </MentorPanel>
    </div>
  )
}

export function MentorTimesheetReviewModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="mentor-timesheets-review-module" className="space-y-6">
      <MentorModuleHeader
        title={
          isThai
            ? 'ตรวจและลงนามใบลงเวลา'
            : 'Timesheet Review & Digital Signature'
        }
        description={
          isThai
            ? 'โครงสร้างคิวตรวจชั่วโมง ลงนาม และส่งคืนแก้ไขตามต้นแบบ'
            : 'Reference queue for hour review, signature, and revision requests.'
        }
        action={
          <MentorDisabledButton
            title={isThai ? 'ยังไม่มี endpoint ใบลงเวลาของพี่เลี้ยง' : 'No mentor-scoped timesheet endpoint'}
          >
            <PenTool className="size-4" />
            {isThai ? 'ลงนามใบลงเวลา' : 'Sign timesheet'}
          </MentorDisabledButton>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(19rem,0.75fr)]">
        <MentorPanel>
          <MentorPanelTitle
            title={isThai ? 'คิวใบลงเวลารายสัปดาห์' : 'Weekly timesheets queue'}
            description={
              isThai
                ? 'ไม่มีรายการจนกว่าจะมี endpoint ของพี่เลี้ยง'
                : 'No entries are rendered until a mentor-scoped endpoint exists.'
            }
            action={<Clock className="size-5 text-primary" />}
          />
          <MentorEmptyModule
            title={isThai ? 'ยังไม่มีใบลงเวลารอลงนาม' : 'No timesheets awaiting signature'}
            description={
              isThai
                ? 'backend ยังไม่มี endpoint สำหรับอ่าน ลงนาม หรือส่งคืนใบลงเวลาของพี่เลี้ยง'
                : 'The backend does not expose mentor timesheet listing, signature, or rejection actions.'
            }
          />
        </MentorPanel>

        <MentorPanel>
          <MentorPanelTitle
            title={isThai ? 'แบบฟอร์มใบลงเวลา' : 'Timesheet template'}
            action={<FileSpreadsheet className="size-5 text-primary" />}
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
              ? 'ไฟล์ตัวอย่างจะดาวน์โหลดได้เมื่อ backend มี template จริง'
              : 'The template download unlocks when the backend provides an official file.'}
          </p>
        </MentorPanel>
      </div>
    </div>
  )
}

export function MentorEvaluationModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="mentor-evaluation-module" className="space-y-6">
      <MentorModuleHeader
        title={
          isThai
            ? 'ประเมินผลการปฏิบัติงานในสถานประกอบการ'
            : 'Workplace Performance Evaluation'
        }
        description={
          isThai
            ? 'โครงสร้างการประเมินกลางภาค/สิ้นสุด ตามต้นแบบ โดยไม่มีคะแนนจำลอง'
            : 'Reference midterm/final evaluation structure without simulated scores.'
        }
        action={
          <MentorDisabledButton
            title={isThai ? 'ยังไม่มี endpoint การประเมินของพี่เลี้ยง' : 'No mentor-scoped evaluation endpoint'}
          >
            <Save className="size-4" />
            {isThai ? 'บันทึกคะแนน' : 'Save score'}
          </MentorDisabledButton>
        }
      />

      <MentorPanel>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            isThai ? '1. การประเมินกลางภาค' : '1. Midterm evaluation',
            isThai ? '2. การประเมินสิ้นสุด' : '2. Final evaluation',
          ].map((phase) => (
            <div
              key={phase}
              className="rounded-xl border border-dashed border-border bg-muted/30 p-4 text-center text-xs font-bold text-muted-foreground"
            >
              {phase}
            </div>
          ))}
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            isThai ? 'ความเป็นมืออาชีพ' : 'Professionalism',
            isThai ? 'ความสามารถเชิงเทคนิค' : 'Technical competence',
            isThai ? 'การทำงานร่วมกัน' : 'Collaboration',
            isThai ? 'คุณภาพงาน' : 'Deliverable quality',
          ].map((criterion) => (
            <div
              key={criterion}
              className="rounded-xl border border-dashed border-border bg-muted/30 p-4"
            >
              <p className="text-xs font-semibold text-muted-foreground">{criterion}</p>
              <p className="mt-3 font-display text-2xl font-bold text-foreground">—</p>
            </div>
          ))}
        </div>

        <textarea
          disabled
          rows={3}
          placeholder={
            isThai ? 'รอข้อมูลการประเมินและข้อมูลนักศึกษาจริง' : 'Awaiting live student and evaluation data'
          }
          className="mt-5 w-full resize-none rounded-xl border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground outline-none"
        />

        <div className="mt-4 flex flex-wrap gap-2">
          <MentorDisabledButton
            title={isThai ? 'ยังไม่มี endpoint การประเมิน' : 'No mentor evaluation endpoint'}
          >
            <Save className="size-4" />
            {isThai ? 'บันทึกและล็อกคะแนน' : 'Save & lock score'}
          </MentorDisabledButton>
        </div>
      </MentorPanel>

      <MentorEmptyModule
        title={isThai ? 'ยังไม่มีผลการประเมินของพี่เลี้ยง' : 'No mentor evaluations'}
        description={
          isThai
            ? 'backend ยังไม่มี endpoint สำหรับผู้สมัคร รอบประเมิน หรือบันทึกคะแนนของพี่เลี้ยง'
            : 'The backend does not expose mentor candidates, evaluation cycles, or score records.'
        }
      />
    </div>
  )
}
